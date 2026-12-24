import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CollapseStateService } from '../../../core/services/collapse-state.service';
import { HoursPipe } from '../../../shared/pipes/hours.pipe';
import { TranslatePluralPipe } from '../../../shared/pipes/translate-plural.pipe';
import { ActionMenu, ActionMenuItem } from '../../../shared/ui/action-menu';
import { Dropdown, DropdownOption } from '../../../shared/ui/dropdown';
import { GameCover } from '../../../shared/ui/game-cover';
import { ICONS } from '../../../shared/ui/icons';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented';
import { Skeleton } from '../../../shared/ui/skeleton';
import { formatRelativeTime } from '../../../shared/utils/relative-time';
import { SyncSource } from '../sync.logic';
import { BrandLogo, SyncBrand } from './brand-logo';
import { PendingFilter, PendingItem, PendingSort, firstPageProgress, pendingKey, visiblePending } from './pending-games.logic';

/** Games rendered at a time: whole libraries can arrive here, each game with its cover. */
export const PENDING_PAGE_SIZE = 24;
/** Distance to the end of the scroll (px) at which the next page is added: about four rows. */
const LOAD_AHEAD_PX = 400;
/** Below this, search and sort add noise: the whole list is a couple of swipes. */
const TOOLBAR_MIN_ITEMS = 7;
/** Placeholder rows while the list gets ready. */
const WAITING_ROWS = [0, 1, 2, 3];

const PLATFORMS: Record<SyncSource, { brand: SyncBrand; name: string }> = {
  steam: { brand: 'steam', name: 'steam.title' },
  psn: { brand: 'playstation', name: 'sync.playstation' },
};

/** How many games each platform has waiting (server counters, which may run ahead of the loaded list). */
export interface PendingTotal {
  source: SyncSource;
  total: number;
}

type RowAction = 'add' | 'ignore';

/** Games imported by every platform and waiting for review: one searchable list with its own scroll. */
@Component({
  selector: 'app-pending-games',
  imports: [
    ActionMenu,
    BrandLogo,
    Dropdown,
    GameCover,
    HoursPipe,
    LucideDynamicIcon,
    NgTemplateOutlet,
    Segmented,
    Skeleton,
    TranslatePipe,
    TranslatePluralPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pending-games.html',
  host: { class: 'block' },
})
export class PendingGames {
  protected readonly icons = ICONS;
  protected readonly key = pendingKey;
  protected readonly platforms = PLATFORMS;
  /** Types the context of the row details template, which Angular gives as `any`. */
  protected readonly asItem = (item: PendingItem): PendingItem => item;
  protected readonly waitingRows = WAITING_ROWS;

  private readonly translate = inject(TranslateService);
  /** Phones hide the checkboxes until "Select" is pressed. */
  protected readonly wide = inject(CollapseStateService).atLeast('md');

  readonly items = input.required<readonly PendingItem[]>();
  /** One entry per platform that takes part in the list; the filter shows with two or more. */
  readonly totals = input.required<readonly PendingTotal[]>();
  readonly loading = input(false);
  /** IGDB is filling the games in the background. */
  readonly enriching = input(false);
  readonly enrichmentCount = input<{ processed: number; total: number } | null>(null);
  /** Keys (`pendingKey`) of the games being ignored. */
  readonly busyKeys = input<ReadonlySet<string>>(new Set());
  /** "hace 2 horas" of the latest sync, for the empty state. */
  readonly lastSync = input<string | null>(null);

  readonly createRun = output<PendingItem>();
  readonly addGame = output<PendingItem>();
  /** One or several games; those that fail stay in `items`, and so stay selected. */
  readonly ignoreGames = output<PendingItem[]>();
  /** Link the title to a library game the name match missed (e.g. a renamed one). */
  readonly linkGame = output<PendingItem>();

  protected readonly total = computed(() => this.totals().reduce((sum, t) => sum + t.total, 0));

  private readonly pickedFilter = signal<PendingFilter>('all');
  /** Falls back to every platform when the picked one leaves the list (unlinked). */
  protected readonly filter = computed<PendingFilter>(() =>
    this.totals().length > 1 && this.totals().some((t) => t.source === this.pickedFilter()) ? this.pickedFilter() : 'all',
  );
  protected readonly filterOptions = computed<SegmentedOption<PendingFilter>[]>(() => {
    this.translate.currentLang();
    const option = (value: PendingFilter, key: string, count: number) => ({
      value,
      label: `${this.translate.instant(key)} ${count}`,
    });
    return [
      option('all', 'sync.pending.all', this.total()),
      ...this.totals().map((t) => option(t.source, PLATFORMS[t.source].name, t.total)),
    ];
  });

  protected readonly query = signal('');
  protected readonly sort = signal<PendingSort>('hours');
  protected readonly sortOptions: readonly DropdownOption<PendingSort>[] = [
    { value: 'hours', label: 'sync.pending.sort.hours' },
    { value: 'recent', label: 'sync.pending.sort.recent' },
    { value: 'name', label: 'sync.pending.sort.name' },
  ];

  /** A new filter, search or order starts over from the first page. */
  private readonly limit = linkedSignal({
    source: () => [this.filter(), this.query(), this.sort()],
    computation: () => PENDING_PAGE_SIZE,
  });

  private readonly ofPlatform = computed(() => {
    const filter = this.filter();
    return filter === 'all' ? this.items() : this.items().filter((item) => item.source === filter);
  });
  protected readonly matches = computed(() => visiblePending(this.ofPlatform(), this.query(), this.sort()));
  protected readonly shown = computed(() => this.matches().slice(0, this.limit()));
  /** Stays while searching, so a list that shrinks under an active search can still clear it. */
  protected readonly showToolbar = computed(() => this.items().length >= TOOLBAR_MIN_ITEMS || this.query() !== '');

  /** The user chose not to wait for the first page. */
  protected readonly skipWaiting = signal(false);
  /**
   * The list opens once its first page has its final covers and data, so they do not change under the
   * user's eyes. Only while the fill runs: a failed or disabled lookup must not hold the list.
   */
  protected readonly firstPage = computed(() =>
    this.enriching() && !this.skipWaiting() && !this.loading()
      ? firstPageProgress(this.matches(), this.query(), this.sort(), PENDING_PAGE_SIZE)
      : null,
  );

  /** Phones: the checkboxes are showing. */
  protected readonly selecting = signal(false);
  private readonly picked = signal<ReadonlySet<string>>(new Set());
  /** Only games in view count: a filter or a search never leaves hidden games selected. */
  protected readonly selected = computed(() => this.matches().filter((item) => this.picked().has(pendingKey(item))));
  protected readonly selectedKeys = computed(() => new Set(this.selected().map(pendingKey)));
  protected readonly ignoring = computed(() => this.busyKeys().size > 0);

  private readonly locale = computed(() => (this.translate.currentLang() === 'en' ? 'en-US' : 'es-ES'));
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  constructor() {
    // Another filter, search or order is another list: read it from the top.
    effect(() => {
      this.filter();
      this.query();
      this.sort();
      const list = untracked(() => this.list()?.nativeElement);
      if (list) list.scrollTop = 0;
    });
    // Every selected game is gone: phones go back to the normal rows. A failed one keeps the selection open.
    let wasIgnoring = false;
    effect(() => {
      const ignoring = this.ignoring();
      if (wasIgnoring && !ignoring && untracked(this.selected).length === 0) this.selecting.set(false);
      wasIgnoring = ignoring;
    });
  }

  protected setFilter(filter: PendingFilter): void {
    this.pickedFilter.set(filter);
  }

  protected lastSession(item: PendingItem): string | null {
    return formatRelativeTime(item.lastPlayedAt, this.locale());
  }

  protected onScroll(event: Event): void {
    const list = event.target as HTMLElement;
    if (list.scrollHeight - list.scrollTop - list.clientHeight < LOAD_AHEAD_PX && this.shown().length < this.matches().length) {
      this.limit.update((limit) => limit + PENDING_PAGE_SIZE);
    }
  }

  private readonly allActions = computed<ActionMenuItem<RowAction>[]>(() => {
    this.translate.currentLang();
    const text = (key: string) => this.translate.instant(key) as string;
    return [
      { value: 'add', label: text('sync.pending.addOnly'), hint: text('sync.pending.addOnlyHint') },
      { value: 'ignore', label: text('steam.ignore'), hint: text('sync.pending.ignoreHint') },
    ];
  });
  /** ONLINE games have no runs: "Add game" is already their main button. */
  private readonly onlineActions = computed(() => this.allActions().filter((action) => action.value !== 'add'));

  protected rowActions(item: PendingItem): ActionMenuItem<RowAction>[] {
    return item.game.category === 'ONLINE' ? this.onlineActions() : this.allActions();
  }

  protected runAction(item: PendingItem, action: RowAction): void {
    if (action === 'add') this.addGame.emit(item);
    else this.ignoreGames.emit([item]);
  }

  protected toggleSelecting(): void {
    if (this.selecting()) this.clearSelection();
    else this.selecting.set(true);
  }

  protected toggle(item: PendingItem): void {
    const key = pendingKey(item);
    this.picked.update((keys) => {
      const next = new Set(keys);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  protected clearSelection(): void {
    this.picked.set(new Set());
    this.selecting.set(false);
  }
}
