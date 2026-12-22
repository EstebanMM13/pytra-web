import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect, untracked } from '@angular/core';
import { toObservable, toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { formatScaledPoint } from '../../shared/utils/rating-scale';
import { PreferencesService } from '../../core/services/preferences.service';
import { Subscription, catchError, filter, map, of } from 'rxjs';
import { Game } from '../../core/models/game.model';
import { GameService } from '../../core/services/game.service';
import { PsnService } from '../../core/services/psn.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { SteamService } from '../../core/services/steam.service';
import { platformNameKey } from '../../core/services/platform.logic';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { Navbar } from '../../shared/navbar/navbar';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { CoverTilt } from '../../shared/ui/cover-tilt';
import { Stuck } from '../../shared/ui/stuck';
import { GameCover } from '../../shared/ui/game-cover';
import { Pagination } from '../../shared/ui/pagination';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatusPill } from '../../shared/ui/status-pill';
import { CategoryBadge, DlcBadge, UpcomingBadge } from '../../shared/ui/game-badges';
import { todayIso } from '../../shared/utils/run-dates';
import { markCoverTransition, posterTransitionName } from '../../shared/utils/cover-transition';
import { GameEditDialog } from './game-edit-dialog/game-edit-dialog';
import {
  isUpcoming,
  libraryPlatforms,
  LibraryCategoryFilter,
  LIBRARY_STATUS_FILTERS,
  orderLibraryResults,
  isOnlineOnly,
  noRunsLabel,
  LibraryQuery,
  LibrarySort,
  LibraryStatusFilter,
  countByStatus,
  filterGames,
  isLibraryGame,
  dlcCount,
  dlcIndex,
  isDlc,
  PENDING_BANNER_KEYS,
  pendingSource,
  LIBRARY_VIEW_KEY,
  LibraryView,
  libraryGenres,
  libraryNames,
  libraryStatusLine,
  matchesLibraryStatus,
  matchesPanelFilters,
  paginate,
  panelFilterCount,
  parseCategoryFilter,
  parseIdList,
  parseLibraryView,
  parseFlag,
  parseNameList,
  parsePage,
  parseSort,
  parseReverse,
  parseRatingRange,
  serializeRatingRange,
  RatingRange,
  parseStatusFilter,
  pruneIds,
  pruneNames,
  serializeFlag,
  serializeIdList,
  serializeNameList,
  gameRating,
  scopeToMatchedRuns,
  sortGames,
  legacyStatusCategory,
  libraryStatusBadge,
  sortDirection,
  visibleStatusTabs,
} from './library.logic';
import { LibraryFilters } from './library-filters';
import { LibraryStatusPicker } from './library-status-picker';
import { LibrarySortChoice, LibrarySortMenu } from './library-sort-menu';
import { LibraryTabs } from './library-tabs';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { decadeParams } from '../stats/stats.logic';
import {
  PlayIndex,
  buildPlayIndex,
  hasPlayFilters,
  picksRuns,
  parseDecade,
  parsePlayedYear,
  parseRange,
  parseReleaseYear,
} from './play-filters.logic';

/** Pause in typing after which the library search text is written to the URL. */
const SEARCH_URL_DELAY_MS = 300;

/** Removable chip of an active panel filter; `id` is the platform / genre id or the developer / publisher name. */
interface FilterChip {
  kind:
    | 'category'
    | 'platform'
    | 'genre'
    | 'developer'
    | 'publisher'
    | 'platinum'
    | 'fullCompletion'
    | 'year'
    | 'decade'
    | 'released'
    | 'days'
    | 'hours'
    | 'rating';
  id: string;
  /** Translation key (or plain text), translated with `params`. */
  label: string;
  params?: Record<string, unknown>;
}

/** Run facts behind the run filters: `index` null with `failed` false while loading (or not needed). */
interface PlayState {
  index: PlayIndex | null;
  failed: boolean;
}

/** The params stats rows link with, cleared together with the panel filters. */
const STATS_FILTER_PARAMS: Params = { year: null, decade: null, released: null, days: null, hours: null };

/**
 * Library (/games): confirmed games with their run aggregates, filtered, sorted and paged on the
 * client. Filters live in the URL (`q`, `status`, `platform` and `genre` as comma-separated ids, `dev` and
 * `pub` as repeated names, `category`, `platinum=1` and `full=1` (100%), `sort`, `page`) so back
 * navigation restores them. Stats rows link here with `year` (played year), `decade` (release
 * decade), `released` (release year), `days` and `hours` (`min-max` / `min-` buckets of completed runs); see play-filters.logic.
 * The list / grid view is a per-device preference (localStorage); the grid shows every result, unpaged.
 */
@Component({
  selector: 'app-games',
  imports: [
    NgTemplateOutlet,
    CoverTilt,
    Stuck,
    GameCover,
    RouterLink,
    TranslatePipe,
    TranslatePluralPipe,
    Navbar,
    HoursPipe,
    RatingPipe,
    RatingTonePipe,
    Pagination,
    Skeleton,
    StatusPill,
    CategoryBadge,
    UpcomingBadge,
    DlcBadge,
    GameEditDialog,
    LibraryFilters,
    LibraryStatusPicker,
    LibrarySortMenu,
    LibraryTabs,
    LucideDynamicIcon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './games.html',
  styleUrls: ['./games.css', '../../shared/ui/platinum-glow.css', '../../shared/ui/cover-tilt.css'],
})
export class Games {
  protected readonly icons = ICONS;
  protected readonly gameRating = gameRating;

  private readonly gameService = inject(GameService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /**
   * md and up (48rem): the list view renders the paged table, below it the mobile list. Only one
   * branch is built, so the desktop never pays for a hidden list of every result.
   */
  protected readonly wide = inject(CollapseStateService).atLeast('md');

  protected readonly statusFilters = LIBRARY_STATUS_FILTERS;
  protected readonly isOnlineOnly = isOnlineOnly;
  protected readonly markCoverTransition = markCoverTransition;
  protected readonly posterTransitionName = posterTransitionName;
  protected readonly noRunsLabel = noRunsLabel;
  protected readonly statusLine = libraryStatusLine;
  protected readonly statusBadge = libraryStatusBadge;
  /** Fixed when the page loads: good enough for a "coming soon" badge. */
  private readonly today = todayIso();
  protected readonly isUpcoming = (game: Game): boolean => isUpcoming(game, this.today);
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);

  /** `null` while loading. */
  private readonly allGames = signal<Game[] | null>(null);
  protected readonly loadError = signal(false);
  protected readonly creating = signal(false);
  protected readonly views: readonly LibraryView[] = ['list', 'grid'];
  protected readonly view = signal<LibraryView>(readLibraryView());

  /** Filters exactly as in the URL. */
  private readonly urlQuery = toSignal(
    this.route.queryParamMap.pipe(
      map(
        (params) =>
          ({
            text: params.get('q') ?? '',
            status: parseStatusFilter(params.get('status')),
            sort: parseSort(params.get('sort')),
            reverse: parseReverse(params.get('rev')),
            rating: parseRatingRange(params.get('rating')),
            platforms: parseIdList(params.get('platform')).map(String),
            genres: parseIdList(params.get('genre')),
            // An old `status=ONLINE` link (the removed Online tab) stands for the Online type filter.
            category: parseCategoryFilter(params.get('category') ?? legacyStatusCategory(params.get('status'))),
            developers: parseNameList(params.getAll('dev')),
            publishers: parseNameList(params.getAll('pub')),
            platinum: parseFlag(params.get('platinum')),
            fullCompletion: parseFlag(params.get('full')),
            decade: parseDecade(params.get('decade')),
            released: parseReleaseYear(params.get('released')),
            play: {
              year: parsePlayedYear(params.get('year')),
              days: parseRange(params.get('days')),
              runHours: parseRange(params.get('hours')),
            },
            page: parsePage(params.get('page')),
          }) satisfies LibraryQuery & { page: number },
      ),
    ),
    { requireSync: true },
  );

  protected readonly loading = computed(() => this.allGames() === null);

  private readonly stats = inject(StatsService);
  private readonly hasPlayFilters = computed(() => hasPlayFilters(this.urlQuery().play));
  /** Filters checked on the runs: the run filters, and the platforms (with a status or an achievement). */
  private readonly needsPlayFacts = computed(() => picksRuns(this.urlQuery().play, this.urlQuery().platforms));
  /**
   * Run facts behind the run filters. Fetched when a run or platform filter is set (most library visits never
   * need them), again each time one is set anew (so a failure is not final), on retry and when a
   * run is saved from this page (the cached facts are invalidated by every write).
   */
  private readonly playState = signal<PlayState>({ index: null, failed: false });
  private playRequest: Subscription | undefined;
  private readonly playIndex = computed(() => this.playState().index);
  /** Run filters set and their facts not loaded yet: the list waits for them. */
  protected readonly playLoading = computed(
    () => this.needsPlayFacts() && !this.playIndex() && !this.playState().failed,
  );
  protected readonly playFailed = computed(() => this.hasPlayFilters() && this.playState().failed);
  /** Played-year options: the years with runs (as the stats period picker has), plus the one in the URL. */
  private readonly statsYears = toSignal(this.stats.getYears().pipe(catchError(() => of([] as number[]))), {
    initialValue: [] as number[],
  });
  protected readonly playedYears = computed(() => {
    const year = this.urlQuery().play.year;
    const years = new Set(this.statsYears());
    if (year !== null) years.add(year);
    return [...years].sort((a, b) => b - a);
  });

  /**
   * Search box text. It filters on every keystroke; the URL (`q`) follows once typing pauses, so
   * a fast typist does not trigger a router navigation (and a history.replaceState) per key.
   */
  protected readonly searchText = signal(this.urlQuery().text);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** `q` this component wrote and whose URL echo has not arrived yet (it must not overwrite newer typing). */
  private echoText: string | null = null;
  /** Last `q` seen in the URL: other filter changes re-emit the params without touching the search box. */
  private urlText = this.searchText();

  /** The URL filters, minus platform / genre ids and developer / publisher names the loaded library does not have. */
  protected readonly query = computed(() => {
    const url = this.urlQuery();
    const text = this.searchText();
    // Typing ahead of the URL behaves like `setText` did: back to the first page.
    const query = text === url.text ? url : { ...url, text, page: 1 };
    if (this.loading()) {
      return query;
    }
    return {
      ...query,
      platforms: pruneIds(query.platforms, this.platforms().map((p) => String(p.id))),
      genres: pruneIds(query.genres, this.genreOptions().map((g) => g.id)),
      developers: pruneNames(query.developers, this.developers()),
      publishers: pruneNames(query.publishers, this.publishers()),
    };
  });
  /** Confirmed games, DLCs included (filter options and run count). */
  protected readonly libraryGames = computed(() => (this.allGames() ?? []).filter(isLibraryGame));
  /** DLCs of each base game: shown as a mark on the base game's card. */
  private readonly dlcs = computed(() => dlcIndex(this.libraryGames()));
  /** Every library game has its own card, DLCs included (a DLC is a game of its own). */
  protected readonly cardGames = this.libraryGames;
  protected readonly dlcCount = (game: Game): number => dlcCount(game, this.dlcs());
  protected readonly isDlc = isDlc;
  /** Games imported by Steam or PSN still waiting for review (not part of the library yet). */
  private readonly pendingGames = computed(() => (this.allGames() ?? []).filter((g) => !isLibraryGame(g)));
  protected readonly pendingReviewCount = computed(() => this.pendingGames().length);
  /** Ids of each integration's pending list (empty when not linked or on failure), to name the source. */
  private readonly steamPendingIds = toSignal(
    inject(SteamService)
      .getPending()
      .pipe(
        map((games) => new Set(games.map((g) => g.id))),
        catchError(() => of(new Set<number>())),
      ),
    { initialValue: new Set<number>() },
  );
  private readonly psnPendingIds = toSignal(
    inject(PsnService)
      .getPending()
      .pipe(
        map((games) => new Set(games.map((g) => g.id))),
        catchError(() => of(new Set<number>())),
      ),
    { initialValue: new Set<number>() },
  );
  /** Banner copy: Steam only, PSN only, or neutral when both (or the source is unknown). */
  protected readonly pendingBannerKey = computed(
    () => PENDING_BANNER_KEYS[pendingSource(this.pendingGames(), this.steamPendingIds(), this.psnPendingIds())],
  );
  /** Only the platforms the user's games were played on (runs or online). */
  protected readonly platforms = computed(() => libraryPlatforms(this.libraryGames()));
  /** Only the genres present in the library. */
  protected readonly genreOptions = computed(() => libraryGenres(this.libraryGames(), formatGenreName));
  /** Developers and publishers present in the library. */
  protected readonly developers = computed(() => libraryNames(this.libraryGames(), (g) => g.developer));
  protected readonly publishers = computed(() => libraryNames(this.libraryGames(), (g) => g.publisher));
  protected readonly filterCount = computed(() => panelFilterCount(this.query()));
  /** Filters only stats links set (release decade / year, days to finish, run hours): counted on the filter button too. */
  protected readonly linkFilterCount = computed(() => {
    const { decade, released, play } = this.query();
    return (decade !== null ? 1 : 0) + (released !== null ? 1 : 0) + (play.days ? 1 : 0) + (play.runHours ? 1 : 0);
  });
  /** Removable chips for the active panel filters. */
  protected readonly filterChips = computed(() => {
    const query = this.query();
    const chips: FilterChip[] = [];
    if (query.category !== 'ALL') {
      chips.push({ kind: 'category', id: query.category, label: `category.${query.category}` });
    }
    if (query.platinum) chips.push({ kind: 'platinum', id: 'platinum', label: 'library.filters.platinum' });
    if (query.fullCompletion) {
      chips.push({ kind: 'fullCompletion', id: 'fullCompletion', label: 'library.filters.fullCompletion' });
    }
    const platforms = new Map(this.platforms().map((p) => [String(p.id), p.name]));
    for (const id of query.platforms) {
      const name = platforms.get(id);
      if (name) chips.push({ kind: 'platform', id, label: this.platformLabel(name) });
    }
    const genres = new Map(this.genreOptions().map((g) => [g.id, g.label]));
    for (const id of query.genres) {
      const label = genres.get(id);
      if (label) chips.push({ kind: 'genre', id: String(id), label });
    }
    for (const name of query.developers) chips.push({ kind: 'developer', id: name, label: name });
    for (const name of query.publishers) chips.push({ kind: 'publisher', id: name, label: name });
    const { year, days, runHours } = query.play;
    if (year !== null) chips.push({ kind: 'year', id: String(year), label: 'library.filters.yearChip', params: { year } });
    if (query.decade !== null) {
      chips.push({ kind: 'decade', id: String(query.decade), label: 'stats.decadeLabel', params: decadeParams(query.decade) });
    }
    if (query.released !== null) {
      const year = query.released;
      chips.push({ kind: 'released', id: String(year), label: 'library.filters.releasedChip', params: { year } });
    }
    if (days) {
      const label = days.max === null ? 'library.filters.daysChipOpen' : 'library.filters.daysChip';
      chips.push({ kind: 'days', id: 'days', label, params: { ...days } });
    }
    if (runHours) {
      const label =
        runHours.max === null
          ? 'library.filters.hoursChipOpen'
          : runHours.min === 0
            ? 'library.filters.hoursChipBelow'
            : 'library.filters.hoursChip';
      chips.push({ kind: 'hours', id: 'hours', label, params: { ...runHours } });
    }
    if (query.rating) {
      const { min, max } = query.rating;
      const label =
        max === null ? 'library.filters.ratingChipMin' : min <= 0 ? 'library.filters.ratingChipMax' : 'library.filters.ratingChip';
      chips.push({
        kind: 'rating',
        id: 'rating',
        label,
        params: { min: this.formatRatingValue(min), max: max === null ? null : this.formatRatingValue(max) },
      });
    }
    return chips;
  });
  private readonly translate = inject(TranslateService);
  private readonly preferences = inject(PreferencesService);
  /** A 0–10 filter bound on the rating scale picked in the settings ("85" on 0–100). */
  private formatRatingValue(value: number): string {
    return formatScaledPoint(value, this.preferences.ratingScale(), this.translate.getCurrentLang() ?? 'es');
  }
  protected readonly platformLabel = (name: string): string => platformNameKey(name) ?? name;
  protected readonly runCount = computed(() =>
    this.libraryGames().reduce((sum, g) => sum + (g.experienceCount ?? 0), 0),
  );

  /** Tab counters follow the name and panel filters, so they add up to what each tab would show. */
  /** Null while the run facts an active run filter needs are loading or failed: no misleading zeros. */
  protected readonly statusCounts = computed<Record<LibraryStatusFilter, number> | null>(() =>
    this.playLoading() || (this.hasPlayFilters() && !this.playIndex())
      ? null
      : countByStatus(
          this.cardGames().filter((g) => matchesPanelFilters(g, this.query(), this.playIndex())),
          (g, status) => matchesLibraryStatus(g, status, this.query(), this.playIndex()),
        ),
  );
  /** Status tabs with games, plus Todos and the active one (web pills; the phone picker filters the same way). */
  protected readonly visibleStatuses = computed(() =>
    visibleStatusTabs(this.statusFilters, this.statusCounts(), this.query().status),
  );
  /** List columns that sort, each with the library sort it applies (the year column is the last played one). */
  protected readonly sortColumns = { game: 'name', hours: 'hours', rating: 'rating', year: 'recent' } as const;
  /** `aria-sort` of a list column: the active sort's direction, `none` for the others. */
  protected columnSort(sort: LibrarySort): 'ascending' | 'descending' | 'none' {
    const query = this.query();
    return query.sort === sort ? sortDirection(sort, query.reverse ?? false) : 'none';
  }
  protected readonly filtered = computed(() =>
    orderLibraryResults(
      // A card shows what the run filters picked (the year's hours, those runs' rating), so sort by that.
      sortGames(
        scopeToMatchedRuns(filterGames(this.cardGames(), this.query(), this.playIndex()), this.query(), this.playIndex()),
        this.query().sort,
        this.query().reverse ?? false,
      ),
      this.query().sort,
    ),
  );
  protected readonly page = computed(() => paginate(this.filtered(), this.query().page));
  protected readonly hasFilters = computed(
    () =>
      !!this.query().text.trim() ||
      this.query().status !== 'ALL' ||
      this.filterCount() > 0,
  );

  constructor() {
    // `?create=1` (from the navbar "Añadir" menu) opens the create dialog once.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      // Old `status=ONLINE` links: rewrite them as Todos with the Online type filter (read that way meanwhile).
      const legacy = legacyStatusCategory(params.get('status'));
      if (legacy) {
        void this.router.navigate([], {
          queryParams: { status: null, category: params.get('category') ?? legacy },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
      if (params.get('create') === '1') {
        this.creating.set(true);
        void this.router.navigate([], { queryParams: { create: null }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    });
    this.load();

    // Run facts: on each (re)applied run filter, and after a run saved from here while one is set.
    toObservable(this.needsPlayFacts)
      .pipe(filter(Boolean), takeUntilDestroyed())
      .subscribe(() => this.loadPlayFacts());
    inject(RunFormLauncher)
      .saved$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.needsPlayFacts()) this.loadPlayFacts();
      });
    inject(DestroyRef).onDestroy(() => this.playRequest?.unsubscribe());

    // External `q` changes (back / forward, links) reach the search box; the echo of our own write is skipped.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const text = params.get('q') ?? '';
      if (text === this.urlText) {
        return;
      }
      this.urlText = text;
      if (text === this.echoText) {
        this.echoText = null;
        return;
      }
      this.echoText = null;
      this.cancelSearchSync();
      this.searchText.set(text);
    });
    inject(DestroyRef).onDestroy(() => this.cancelSearchSync());

    // Unknown platform / genre ids and developer / publisher names (stale links): drop them from the URL too.
    effect(() => {
      if (this.loading()) {
        return;
      }
      const url = this.urlQuery();
      const { platforms, genres, developers, publishers } = this.query();
      if (
        platforms.length !== url.platforms.length ||
        genres.length !== url.genres.length ||
        developers.length !== url.developers.length ||
        publishers.length !== url.publishers.length
      ) {
        untracked(() =>
          this.updateQuery({
            platform: serializeIdList(platforms),
            genre: serializeIdList(genres),
            dev: serializeNameList(developers),
            pub: serializeNameList(publishers),
          }),
        );
      }
    });

    // `?page=` beyond the last page (or after filtering): rewrite the URL to the page shown.
    effect(() => {
      if (this.loading()) {
        return;
      }
      const shown = this.page().page;
      if (this.query().page !== shown) {
        untracked(() => this.updateQuery({ page: shown > 1 ? shown : null }));
      }
    });
  }

  private load(): void {
    this.loadError.set(false);
    this.gameService.findAll().subscribe({
      next: (games) => this.allGames.set(games),
      error: () => {
        this.allGames.set([]);
        this.loadError.set(true);
      },
    });
  }

  /**
   * Fetches the run facts. A refresh keeps the facts on screen until the new ones arrive; a failure
   * only shows the error state when there is nothing to show.
   */
  protected loadPlayFacts(): void {
    this.playRequest?.unsubscribe();
    this.playState.update((state) => ({ index: state.index, failed: false }));
    this.playRequest = this.stats.getPlayFacts().subscribe({
      next: (facts) => this.playState.set({ index: buildPlayIndex(facts), failed: false }),
      error: () => this.playState.update((state) => ({ index: state.index, failed: !state.index })),
    });
  }

  protected setText(text: string): void {
    this.searchText.set(text);
    this.cancelSearchSync();
    this.searchTimer = setTimeout(() => {
      this.searchTimer = undefined;
      this.updateQuery({ page: null });
    }, SEARCH_URL_DELAY_MS);
  }

  private cancelSearchSync(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
  }

  protected setStatus(status: LibraryStatusFilter): void {
    this.updateQuery({ status: status === 'ALL' ? null : status, page: null });
  }

  /** A new sort starts in its normal direction; the chosen sort again flips the direction. */
  protected setSort(sort: string): void {
    const parsed: LibrarySort = parseSort(sort);
    const { sort: current, reverse } = this.query();
    const flip = parsed === current ? !reverse : false;
    this.updateQuery({ sort: parsed === 'recent' ? null : parsed, rev: flip ? '1' : null, page: null });
  }

  /** The sort menu picks a sort and its direction at once. */
  protected applySort({ sort, reverse }: LibrarySortChoice): void {
    this.updateQuery({ sort: sort === 'recent' ? null : sort, rev: reverse ? '1' : null, page: null });
  }

  protected setRating(range: RatingRange | null): void {
    this.updateQuery({ rating: serializeRatingRange(range), page: null });
  }

  protected setPlatforms(platforms: readonly string[]): void {
    this.updateQuery({ platform: serializeIdList(parseIdList(platforms.join(','))), page: null });
  }

  protected setGenres(genres: readonly number[]): void {
    this.updateQuery({ genre: serializeIdList(parseIdList(genres.join(','))), page: null });
  }

  protected setDevelopers(developers: readonly string[]): void {
    this.updateQuery({ dev: serializeNameList(parseNameList(developers)), page: null });
  }

  protected setPublishers(publishers: readonly string[]): void {
    this.updateQuery({ pub: serializeNameList(parseNameList(publishers)), page: null });
  }

  protected setPlatinum(on: boolean): void {
    this.updateQuery({ platinum: serializeFlag(on), page: null });
  }

  protected setFullCompletion(on: boolean): void {
    this.updateQuery({ full: serializeFlag(on), page: null });
  }

  protected setPlayedYear(year: number | null): void {
    this.updateQuery({ year, page: null });
  }

  protected removeChip(chip: Pick<FilterChip, 'kind' | 'id'>): void {
    const query = this.query();
    if (chip.kind === 'category') this.setCategory('ALL');
    else if (chip.kind === 'platinum') this.setPlatinum(false);
    else if (chip.kind === 'fullCompletion') this.setFullCompletion(false);
    else if (chip.kind === 'platform') this.setPlatforms(query.platforms.filter((p) => p !== chip.id));
    else if (chip.kind === 'developer') this.setDevelopers(query.developers.filter((d) => d !== chip.id));
    else if (chip.kind === 'publisher') this.setPublishers(query.publishers.filter((p) => p !== chip.id));
    else if (chip.kind === 'year') this.setPlayedYear(null);
    else if (chip.kind === 'decade') this.updateQuery({ decade: null, page: null });
    else if (chip.kind === 'released') this.updateQuery({ released: null, page: null });
    else if (chip.kind === 'days') this.updateQuery({ days: null, page: null });
    else if (chip.kind === 'hours') this.updateQuery({ hours: null, page: null });
    else if (chip.kind === 'rating') this.setRating(null);
    else this.setGenres(query.genres.filter((g) => String(g) !== chip.id));
  }

  /** Clears the filter panel only (type, platforms, genres, developers, publishers, platinum, 100%, stats filters); search and status tab stay. */
  protected clearPanelFilters(): void {
    this.updateQuery({
      ...STATS_FILTER_PARAMS,
      platform: null,
      genre: null,
      category: null,
      dev: null,
      pub: null,
      platinum: null,
      full: null,
      rating: null,
      page: null,
    });
  }

  protected setCategory(category: string): void {
    const parsed: LibraryCategoryFilter = parseCategoryFilter(category);
    this.updateQuery({ category: parsed === 'ALL' ? null : parsed, page: null });
  }

  protected setPage(page: number): void {
    this.updateQuery({ page: page > 1 ? page : null }, false);
  }

  protected setView(view: LibraryView): void {
    this.view.set(view);
    try {
      localStorage.setItem(LIBRARY_VIEW_KEY, view);
    } catch {
      // Storage unavailable (private mode, quota): keep the in-memory choice only.
    }
  }

  protected clearFilters(): void {
    this.updateQuery({
      ...STATS_FILTER_PARAMS,
      q: null,
      status: null,
      platform: null,
      genre: null,
      category: null,
      dev: null,
      pub: null,
      platinum: null,
      full: null,
      rating: null,
      page: null,
    });
  }

  /** Typing and toggles replace the history entry; page changes push one so "back" pages back. */
  private updateQuery(params: Params, replaceUrl = true): void {
    // Every URL write carries the search text, so a pending search is never lost or reverted.
    this.cancelSearchSync();
    if ('q' in params) {
      this.searchText.set(params['q'] ?? '');
    }
    const q = this.searchText();
    const echo = q !== this.urlQuery().text ? q : null;
    if (echo !== null) {
      this.echoText = echo;
    }
    params = { ...params, q: q || null };
    // A cancelled or failed navigation never echoes: drop the expectation so it cannot swallow a
    // later back / forward to the same text.
    const dropEcho = () => {
      if (echo !== null && this.echoText === echo) {
        this.echoText = null;
      }
    };
    this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams: params,
        queryParamsHandling: 'merge',
        replaceUrl,
      })
      .then((navigated) => {
        if (!navigated) dropEcho();
      }, dropEcho);
  }

  protected onGameCreated(game: Game): void {
    this.creating.set(false);
    this.allGames.update((list) => [...(list ?? []), game]);
    this.router.navigate(['/games', game.id]);
  }
}

function readLibraryView(): LibraryView {
  try {
    return parseLibraryView(localStorage.getItem(LIBRARY_VIEW_KEY));
  } catch {
    return 'grid';
  }
}
