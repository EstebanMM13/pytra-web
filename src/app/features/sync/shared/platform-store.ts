import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Observable, Subscription, firstValueFrom, forkJoin, map } from 'rxjs';
import { EnrichmentProgress } from '../../../core/models/enrichment.model';
import { Experience } from '../../../core/models/experience.model';
import { Game, GameRequest } from '../../../core/models/game.model';
import { SteamSyncResult } from '../../../core/models/steam.model';
import { DemoModeService } from '../../../core/services/demo-mode.service';
import { ExperienceService } from '../../../core/services/experience.service';
import { RunFormLauncher } from '../../../core/services/run-form-launcher.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { formatRelativeTime } from '../../../shared/utils/relative-time';
import {
  PendingChange,
  PendingCounters,
  SyncSource,
  applyPendingChange,
  enrichmentCount,
  manualLinkErrorKey,
  mergePending,
  mergePolledStatus,
  withFillStarting,
} from '../sync.logic';
import { SyncBrand } from './brand-logo';
import { pollWhileEnriching } from './enrichment-poll';
import { PendingItem } from './pending-games.logic';
import { PendingConfirmMode } from './pending-review';

/** What the status of every platform has in common. */
export interface PlatformStatus extends PendingCounters {
  linked: boolean;
  configured: boolean;
  lastSyncAt: string | null;
  enrichment?: EnrichmentProgress | null;
}

/** A title the user told a platform not to import, whichever platform it is. */
export interface IgnoredItem {
  id: string;
  name: string;
  /** Console of the title, when the platform has several. */
  badge: string | null;
}

/** Title being linked by hand to a library game: a pending game or an ignored title. */
export type LinkOrigin = { pendingGameId: number } | { ignoredId: string };

/** The API of one platform integration. */
export interface PlatformApi<S, P> {
  getStatus(): Observable<S>;
  getPending(): Observable<P[]>;
  getIgnored(): Observable<IgnoredItem[]>;
  sync(): Observable<SteamSyncResult>;
  unlink(): Observable<void>;
  confirmPending(gameId: number, request: GameRequest): Observable<Game>;
  ignorePending(gameId: number): Observable<unknown>;
  unignore(id: string): Observable<unknown>;
  linkPending(pendingGameId: number, gameId: number): Observable<Game>;
  linkIgnored(id: string, gameId: number): Observable<Game>;
}

/**
 * State and actions of one platform on the Sync page (account, sync, games to review, ignored titles),
 * with nothing about how it is drawn: the page combines the platforms in one review list.
 * Provided by the page, so it lives as long as the page does. Translation keys come from `<source>.*`.
 */
@Directive()
export abstract class PlatformStore<S extends PlatformStatus = PlatformStatus, P extends Game = Game> {
  abstract readonly source: SyncSource;
  abstract readonly brand: SyncBrand;
  /** Translation key of the platform's name. */
  abstract readonly nameKey: string;
  /** Name of the linked account; null when the API hides it. */
  abstract readonly accountName: () => string | null;

  protected abstract readonly api: PlatformApi<S, P>;
  /** API error code -> translation key. */
  protected abstract readonly errorKeys: Record<string, string>;
  protected abstract toItem(game: P): PendingItem<P>;
  /** Translation key for a failed call: the API code's message, else `fallback`. */
  protected abstract errorKeyFor(err: HttpErrorResponse, fallback: string): string;
  /** Platform a run started from this game is played on. */
  protected abstract runPlatform(game: P): string;
  /** The runs the API created with the imported hours. */
  protected abstract importedRuns(runs: readonly Experience[]): Experience[];

  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly experienceService = inject(ExperienceService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  /** Read-only demo: every action is shown, but each one stops at the demo toast (no inline error). */
  protected readonly demoMode = inject(DemoModeService);
  private readonly toast = inject(ToastService);
  protected readonly translate = inject(TranslateService);
  protected readonly router = inject(Router);

  readonly status: WritableSignal<S | null> = signal<S | null>(null);
  readonly statusLoading = signal(true);
  readonly pending = signal<P[]>([]);
  readonly pendingLoading = signal(true);
  readonly ignored = signal<IgnoredItem[]>([]);
  readonly syncing = signal(false);
  /** Waiting for its turn in "sync all". */
  readonly queued = signal(false);
  readonly unlinking = signal(false);
  readonly confirmingUnlink = signal(false);
  readonly syncResult = signal<SteamSyncResult | null>(null);
  readonly errorKey = signal<string | null>(null);
  readonly noticeKey = signal<string | null>(null);

  readonly linked = computed(() => !!this.status()?.linked);
  /** The server can sync the linked account. */
  readonly canSync = computed(() => this.linked() && !!this.status()?.configured);
  protected readonly locale = computed(() => (this.translate.currentLang() === 'en' ? 'en-US' : 'es-ES'));
  readonly lastSyncRelative = computed(() => formatRelativeTime(this.status()?.lastSyncAt, this.locale()));
  /** Server counters (GET /status), falling back to the loaded lists if the API omits them. */
  readonly pendingTotal = computed(() => this.status()?.pendingCount ?? this.pending().length);
  readonly ignoredTotal = computed(() => this.status()?.ignoredCount ?? this.ignored().length);
  /** IGDB is filling the pending games in the background (after a sync). */
  readonly enriching = computed(() => !!this.status()?.enrichment?.active);
  readonly enrichmentCount = computed(() => enrichmentCount(this.status()?.enrichment));
  readonly pendingItems = computed<PendingItem<P>[]>(() => this.pending().map((game) => this.toItem(game)));

  /**
   * Pending games confirmed, linked or ignored here: a background refresh sent before that change must
   * not bring them back (ids are never reused).
   */
  private readonly removedPendingIds = new Set<number>();
  /** Refreshes the pending list while IGDB fills it in the background; null when not polling. */
  private enrichmentPoll: Subscription | null = null;
  private destroyed = false;
  /** Bumped on every local change to the status counters (confirm, ignore, un-ignore). */
  private localChanges = 0;

  constructor() {
    this.destroyRef.onDestroy(() => (this.destroyed = true));
  }

  /** First load; the page calls it once. */
  load(): void {
    this.reload();
  }

  private reload(): void {
    this.loadStatus();
    this.loadPending();
    this.loadIgnored();
  }

  /** Syncs the account. Resolves when it ends, well or not (a failure stays in `errorKey`). */
  sync(): Promise<void> {
    if (this.syncing() || this.demoMode.blockWrite()) return Promise.resolve();
    this.syncing.set(true);
    this.clearMessages();
    this.syncResult.set(null);
    return new Promise((resolve) => {
      this.api.sync().subscribe({
        next: (result) => {
          this.syncing.set(false);
          this.syncResult.set(result);
          this.status.update((status) => (status ? withFillStarting(status) : status));
          this.loadStatus();
          this.loadPending();
          resolve();
        },
        error: (err: HttpErrorResponse) => {
          this.syncing.set(false);
          this.errorKey.set(this.errorKeyFor(err, `${this.source}.errors.syncFailed`));
          resolve();
        },
      });
    });
  }

  unlink(): void {
    if (this.demoMode.blockWrite()) return;
    this.unlinking.set(true);
    this.errorKey.set(null);
    this.api.unlink().subscribe({
      next: () => {
        this.unlinking.set(false);
        this.confirmingUnlink.set(false);
        this.syncResult.set(null);
        this.noticeKey.set(`${this.source}.unlinked`);
        this.reload();
      },
      error: (err: HttpErrorResponse) => {
        this.unlinking.set(false);
        this.errorKey.set(this.errorKeyFor(err, `${this.source}.errors.unlinkFailed`));
      },
    });
  }

  /**
   * Ignores a pending game. Resolves to null when done, or to the translation key of the error, and then
   * the game stays in the list. The caller holds the demo guard (it may ignore several in a row).
   */
  async ignore(gameId: number): Promise<string | null> {
    try {
      await firstValueFrom(this.api.ignorePending(gameId), { defaultValue: undefined });
    } catch (err: unknown) {
      return this.errorKeyFor(err as HttpErrorResponse, `${this.source}.errors.ignoreFailed`);
    }
    this.removePending(gameId);
    this.applyChange('ignored');
    return null;
  }

  readonly confirmPending = (gameId: number, request: GameRequest): Observable<Game> =>
    this.api.confirmPending(gameId, request);

  /**
   * Links the title to a library game. The API keeps the title's current playtime as the baseline, so only
   * later play is added there; the pending placeholder or the ignore entry goes away. Resolves to null when
   * done, or to the translation key of the error. The caller holds the demo guard.
   */
  async linkTo(origin: LinkOrigin, gameId: number): Promise<string | null> {
    const isPending = 'pendingGameId' in origin;
    try {
      const game = await firstValueFrom(
        isPending ? this.api.linkPending(origin.pendingGameId, gameId) : this.api.linkIgnored(origin.ignoredId, gameId),
      );
      if (isPending) this.removePending(origin.pendingGameId);
      else this.ignored.update((list) => list.filter((title) => title.id !== origin.ignoredId));
      this.loadStatus();
      this.toast.success(this.translate.instant('sync.link.done', { name: game.name }));
      return null;
    } catch (err: unknown) {
      return manualLinkErrorKey(err as HttpErrorResponse, this.errorKeys, !isPending);
    }
  }

  unignore(title: IgnoredItem): void {
    if (this.demoMode.blockWrite()) return;
    this.api.unignore(title.id).subscribe({
      next: () => {
        this.ignored.update((list) => list.filter((t) => t.id !== title.id));
        this.applyChange('unignored');
        // The ignored titles are shown in a sheet that covers the page: a toast is what gets seen.
        this.toast.success(this.translate.instant(`${this.source}.unignored`));
      },
      error: () => this.toast.error(this.translate.instant(`${this.source}.errors.generic`)),
    });
  }

  /** After the review dialog confirmed `reviewed`; `saved` is the library game as the API returned it. */
  onConfirmed(reviewed: P, saved: Game, mode: PendingConfirmMode): void {
    if (this.pending().some((game) => game.id === saved.id)) {
      this.applyChange('confirmed');
    }
    this.removePending(saved.id);
    this.toast.success(this.translate.instant(`${this.source}.confirmed`, { name: saved.name }));
    if (mode === 'run') {
      this.openRunFor(saved, this.runPlatform(reviewed));
    }
  }

  loadIgnored(): void {
    this.api.getIgnored().subscribe({
      next: (titles) => this.ignored.set(titles),
      error: () => this.ignored.set([]),
    });
  }

  protected clearMessages(): void {
    this.errorKey.set(null);
    this.noticeKey.set(null);
  }

  protected loadStatus(): void {
    const statusErrorKey = `${this.source}.errors.generic`;
    this.api.getStatus().subscribe({
      next: (status) => {
        this.status.set(status);
        this.statusLoading.set(false);
        // A later successful load clears the banner a failed one left behind.
        if (this.errorKey() === statusErrorKey) this.errorKey.set(null);
        if (status.enrichment?.active) this.watchEnrichment();
      },
      error: () => {
        this.statusLoading.set(false);
        this.errorKey.set(statusErrorKey);
      },
    });
  }

  protected loadPending(): void {
    this.api.getPending().subscribe({
      next: (pending) => {
        this.pending.set(mergePending(pending, this.removedPendingIds));
        this.pendingLoading.set(false);
      },
      error: () => this.pendingLoading.set(false),
    });
  }

  private removePending(gameId: number): void {
    this.removedPendingIds.add(gameId);
    this.pending.update((list) => list.filter((game) => game.id !== gameId));
  }

  /** Keeps the status counters in step with local list changes (no refetch needed). */
  private applyChange(change: PendingChange): void {
    this.localChanges++;
    this.status.update((status) => (status ? applyPendingChange(status, change) : status));
  }

  /**
   * Confirming a SINGLEPLAYER game makes the API create a run with the imported hours (one per linked
   * console), so those runs are opened one after another to complete them (status, rating…) instead of a
   * new one that would count the hours twice. HYBRID hours go to the game's online playtime: open a fresh
   * run without hours, with a note that hours logged in it move out of the online playtime (the API takes
   * them out). ONLINE games have no runs at all, so their page (with the online hours) is shown instead.
   */
  private openRunFor(game: Game, platform: string): void {
    if (game.category === 'ONLINE') {
      this.toast.show(this.translate.instant('game.onlineNoRuns'), 'info');
      void this.router.navigate(['/games', game.id]);
      return;
    }
    if (game.category !== 'SINGLEPLAYER') {
      this.runFormLauncher.openNewRun(game.id, { platform }, `runForm.importedHoursHint.${this.source}`);
      return;
    }
    this.experienceService.findAllByGame(game.id).subscribe({
      next: (runs) => {
        const imported = this.importedRuns(runs);
        if (imported.length > 0) {
          this.runFormLauncher.openEditRuns(imported);
        } else {
          this.runFormLauncher.openNewRun(game.id, { platform });
        }
      },
      error: () => this.runFormLauncher.openNewRun(game.id, { platform }),
    });
  }

  /**
   * While IGDB fills the pending games (the sync queues it), refreshes status and list so filled
   * covers, names and genres show up without a reload. Rows confirmed or ignored here meanwhile stay
   * gone, and an open review dialog keeps the game it was opened with.
   */
  private watchEnrichment(): void {
    if (this.enrichmentPoll || this.destroyed) return;
    this.enrichmentPoll = pollWhileEnriching(
      () => {
        const changesAtRequest = this.localChanges;
        return forkJoin({ status: this.api.getStatus(), pending: this.api.getPending() }).pipe(
          map((snapshot) => ({ ...snapshot, stale: changesAtRequest !== this.localChanges })),
        );
      },
      () => this.document.hidden,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ status, pending, stale }) => {
          this.status.update((current) => mergePolledStatus(current, status, stale));
          this.pending.set(mergePending(pending, this.removedPendingIds));
        },
        complete: () => {
          this.enrichmentPoll = null;
          if (this.destroyed) return;
          const capReached = !!this.status()?.enrichment?.active;
          this.loadPending();
          // Cap reached while the fill still runs: ask again instead of hiding the indicator; a fresh
          // status restarts the polling if the fill is still active (the API always ends it).
          if (capReached) this.loadStatus();
        },
      });
  }
}
