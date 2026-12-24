import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Game } from '../../core/models/game.model';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { DemoModeService } from '../../core/services/demo-mode.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { ICONS } from '../../shared/ui/icons';
import { translatePlural } from '../../shared/utils/plural';
import { GameEditDialog } from '../games/game-edit-dialog/game-edit-dialog';
import { OtherConnections } from './connections/other-connections';
import { PsnLinkForm } from './psn/psn-link-form';
import { PsnStore } from './psn/psn-store';
import { AccountCard } from './shared/account-card';
import { IgnoredSheet } from './shared/ignored-sheet';
import { LinkGameDialog } from './shared/link-game-dialog';
import { PendingGames } from './shared/pending-games';
import { PendingItem, pendingKey } from './shared/pending-games.logic';
import { PendingConfirmMode } from './shared/pending-review';
import { IgnoredItem, LinkOrigin, PlatformStore } from './shared/platform-store';
import { SteamConnect } from './steam/steam-connect';
import { SteamStore } from './steam/steam-store';
import { SyncSource } from './sync.logic';

/** Title being linked by hand to a library game. */
interface LinkTarget {
  store: PlatformStore;
  name: string;
  origin: LinkOrigin;
}

/**
 * Sync page: the accounts (Steam and PlayStation), one list with the games both left for review, and the
 * other connections. Each platform keeps its state in its own store; this page combines them.
 */
@Component({
  selector: 'app-sync',
  imports: [
    AccountCard,
    GameEditDialog,
    IgnoredSheet,
    LinkGameDialog,
    LucideDynamicIcon,
    Navbar,
    NgTemplateOutlet,
    OtherConnections,
    PendingGames,
    PsnLinkForm,
    SteamConnect,
    TranslatePipe,
  ],
  providers: [SteamStore, PsnStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sync.html',
})
export class Sync {
  protected readonly icons = ICONS;
  protected readonly steam = inject(SteamStore);
  protected readonly psn = inject(PsnStore);
  private readonly stores: readonly PlatformStore[] = [this.steam, this.psn];

  private readonly demoMode = inject(DemoModeService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  /** Phones show both accounts, and "Sync all", in a single card. */
  protected readonly wide = inject(CollapseStateService).atLeast('md');

  protected readonly anyLinked = computed(() => this.stores.some((store) => store.linked()));
  protected readonly syncable = computed(() => this.stores.filter((store) => store.canSync()));
  private readonly syncingAll = signal(false);
  protected readonly syncBusy = computed(() => this.syncingAll() || this.stores.some((store) => store.syncing()));

  /** The platforms that take part in the review list. */
  private readonly reviewed = computed(() => this.stores.filter((store) => store.linked() || store.pending().length > 0));
  protected readonly showPending = computed(() => this.reviewed().length > 0);
  protected readonly pendingItems = computed<PendingItem[]>(() =>
    this.reviewed().flatMap((store) => {
      // A game still without IGDB data only matters while its platform is being filled.
      const enriching = store.enriching();
      return store.pendingItems().map((item) => (enriching ? item : { ...item, metadataPending: false }));
    }),
  );
  protected readonly pendingTotals = computed(() =>
    this.reviewed().map((store) => ({ source: store.source, total: store.pendingTotal() })),
  );
  protected readonly pendingLoading = computed(() => this.reviewed().some((store) => store.pendingLoading()));
  protected readonly enriching = computed(() => this.reviewed().some((store) => store.enriching()));
  /** Null until every platform being filled reports its count: a partial sum would jump back. */
  protected readonly enrichmentCount = computed(() => {
    const counts = this.reviewed()
      .filter((store) => store.enriching())
      .map((store) => store.enrichmentCount());
    return counts.reduce<{ processed: number; total: number } | null>(
      (sum, count) => (sum && count ? { processed: sum.processed + count.processed, total: sum.total + count.total } : null),
      { processed: 0, total: 0 },
    );
  });
  /** Relative time of the latest sync of any account. */
  protected readonly lastSync = computed(() => {
    const synced = this.stores.filter((store) => store.linked() && store.status()?.lastSyncAt);
    const time = (store: PlatformStore) => Date.parse(store.status()?.lastSyncAt ?? '');
    return synced.sort((a, b) => time(b) - time(a))[0]?.lastSyncRelative() ?? null;
  });

  protected readonly busyKeys = signal<ReadonlySet<string>>(new Set());
  /** Pending game under review in the confirm dialog, and what happens after confirming. */
  readonly confirmTarget = signal<{ item: PendingItem; mode: PendingConfirmMode } | null>(null);
  /** The dialog's review step; built once per target, since it is an input. */
  protected readonly pendingReview = computed(() => {
    const target = this.confirmTarget();
    return target
      ? { source: target.item.source, mode: target.mode, confirmWith: this.storeOf(target.item.source).confirmPending }
      : null;
  });
  readonly linkTarget = signal<LinkTarget | null>(null);
  protected readonly linkSaving = signal(false);
  protected readonly linkErrorKey = signal<string | null>(null);
  protected readonly ignoredOf = signal<PlatformStore | null>(null);

  constructor() {
    for (const store of this.stores) store.load();
  }

  /** One account after another, never at once. A failed one shows its error in its card and the rest go on. */
  async syncAll(): Promise<void> {
    if (this.syncBusy() || this.demoMode.blockWrite()) return;
    const queue = this.syncable();
    this.syncingAll.set(true);
    for (const store of queue) store.queued.set(true);
    for (const store of queue) {
      store.queued.set(false);
      await store.sync();
    }
    this.syncingAll.set(false);
  }

  protected review(item: PendingItem, mode: PendingConfirmMode): void {
    this.confirmTarget.set({ item, mode });
  }

  onConfirmed(game: Game): void {
    const target = this.confirmTarget();
    this.confirmTarget.set(null);
    if (target) this.storeOf(target.item.source).onConfirmed(target.item.game, game, target.mode);
  }

  /** Ignores the games one by one (the API has no bulk call). Those that fail stay in the list. */
  async ignore(items: readonly PendingItem[]): Promise<void> {
    if (this.busyKeys().size > 0 || this.demoMode.blockWrite()) return;
    this.busyKeys.set(new Set(items.map(pendingKey)));
    const errors: string[] = [];
    for (const item of items) {
      const errorKey = await this.storeOf(item.source).ignore(item.game.id);
      if (errorKey) errors.push(errorKey);
    }
    for (const source of new Set(items.map((item) => item.source))) this.storeOf(source).loadIgnored();
    this.busyKeys.set(new Set());
    if (errors.length === 0) return;
    this.toast.error(
      items.length === 1
        ? (this.translate.instant(errors[0]) as string)
        : translatePlural(this.translate, 'sync.pending.ignoreFailed', errors.length),
    );
  }

  protected linkPending(item: PendingItem): void {
    this.openLink({ store: this.storeOf(item.source), name: item.game.name, origin: { pendingGameId: item.game.id } });
  }

  protected linkIgnored(store: PlatformStore, title: IgnoredItem): void {
    this.openLink({ store, name: title.name, origin: { ignoredId: title.id } });
  }

  async linkTo(gameId: number): Promise<void> {
    const target = this.linkTarget();
    if (!target || this.linkSaving() || this.demoMode.blockWrite()) return;
    this.linkSaving.set(true);
    this.linkErrorKey.set(null);
    const errorKey = await target.store.linkTo(target.origin, gameId);
    this.linkSaving.set(false);
    if (errorKey) this.linkErrorKey.set(errorKey);
    else this.linkTarget.set(null);
  }

  private openLink(target: LinkTarget): void {
    this.linkErrorKey.set(null);
    this.linkTarget.set(target);
  }

  private storeOf(source: SyncSource): PlatformStore {
    return source === 'steam' ? this.steam : this.psn;
  }
}
