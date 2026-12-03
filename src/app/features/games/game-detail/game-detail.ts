import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Experience } from '../../../core/models/experience.model';
import { Game } from '../../../core/models/game.model';
import { ExperienceService } from '../../../core/services/experience.service';
import { GameService } from '../../../core/services/game.service';
import { UserDataCache } from '../../../core/services/user-data-cache';
import { RunFormLauncher } from '../../../core/services/run-form-launcher.service';
import { Navbar } from '../../../shared/navbar/navbar';
import { formatGenreName } from '../../../shared/pipes/genre-name.pipe';
import { HoursPipe } from '../../../shared/pipes/hours.pipe';
import { RatingPipe } from '../../../shared/pipes/rating.pipe';
import { PlatformLabel, platformDisplayName } from '../../../shared/ui/platform-label';
import { PlatformRef } from '../../../core/models/platform.model';
import { distinctPlatformRefs, orderPlatformRefsLike } from '../../../core/services/platform.logic';
import { PlatformService } from '../../../core/services/platform.service';
import { RatingTonePipe } from '../../../shared/pipes/rating-tone.pipe';
import { RunRow } from '../../../shared/ui/run-row';
import { GameCover } from '../../../shared/ui/game-cover';
import { SectionHeader } from '../../../shared/ui/section-header';
import { Skeleton } from '../../../shared/ui/skeleton';
import { PreferencesService } from '../../../core/services/preferences.service';
import { StatCard } from '../../../shared/ui/stat-card';
import { StatusPill } from '../../../shared/ui/status-pill';
import { formatDayMonthYear, formatRunPeriod } from '../../../shared/utils/run-dates';
import { GameEditDialog } from '../game-edit-dialog/game-edit-dialog';
import { AddDlcDialog } from './add-dlc-dialog';
import { GenreChips } from './genre-chips';
import { GameDiaryDays } from './game-diary-days';
import { ScrollParallax } from '../../../shared/ui/scroll-parallax';
import { CoverViewer } from './cover-viewer';
import { TitleClamp } from './title-clamp';
import { OnlinePlaytimeCard } from './online-playtime-card';
import { OnlinePlaytimeStore } from './online-playtime.store';
import { CategoryBadge, UpcomingBadge } from '../../../shared/ui/game-badges';
import { figureFontSize } from '../../../shared/ui/stat-card';
import { dlcIndex, gameRating, isDlc, isUpcoming } from '../library.logic';

/** Newest run first: end date, else start date, else stored year; ties by id. */
function byRecencyDesc(a: Experience, b: Experience): number {
  const key = (e: Experience) => e.endDate ?? e.startDate ?? (e.year ? `${e.year}-01-01` : '');
  return key(b).localeCompare(key(a)) || b.id - a.id;
}

/** Saga order: release date (undated last), then name. */
function byRelease(a: Game, b: Game): number {
  const ra = a.releaseDate ?? '9999';
  const rb = b.releaseDate ?? '9999';
  return ra.localeCompare(rb) || a.name.localeCompare(b.name);
}

/** Grid classes of the stats section (`section`) and of each card of it (empty: one cell). */
interface StatsGrid {
  section: string;
  /** Hours card shows the figure beside the campaign / online bar and legend. */
  wideHours: boolean;
  hours: string;
  runs: string;
  avg: string;
  best: string;
  /** Online rating card of ONLINE games. */
  rating: string;
  /** The 100% and platinum cards. */
  trophies: string;
}

const PLAIN_GRID: StatsGrid = {
  section: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
  wideHours: false,
  hours: '',
  runs: '',
  avg: '',
  best: '',
  rating: '',
  trophies: '',
};

const PLAIN_ONLINE_GRID: StatsGrid = { ...PLAIN_GRID, section: 'grid-cols-2 md:grid-cols-4' };

const WIDE_HOURS_HYBRID_GRID: StatsGrid = {
  section: 'grid-cols-6 md:grid-cols-12 xl:grid-cols-7',
  wideHours: true,
  hours: 'col-span-6 xl:col-span-2',
  runs: 'col-span-2 md:col-span-3 xl:col-span-1',
  avg: 'col-span-2 md:col-span-3 xl:col-span-1',
  best: 'col-span-2 md:col-span-4 xl:col-span-1',
  rating: '',
  trophies: 'col-span-3 md:col-span-4 xl:col-span-1',
};

const WIDE_HOURS_ONLINE_GRID: StatsGrid = {
  section: 'grid-cols-6 md:grid-cols-2 lg:grid-cols-5',
  wideHours: true,
  hours: 'col-span-6 md:col-span-1 lg:col-span-2',
  runs: '',
  avg: '',
  best: '',
  rating: 'col-span-2 md:col-span-1',
  trophies: 'col-span-2 md:col-span-1',
};

/** One part of the hours card's bar and legend. */
interface HoursSegment {
  key: 'campaign' | 'online' | 'base' | 'dlc';
  labelKey: string;
  hours: number;
  /** Share of the bar, in percent. */
  share: number;
  /** Bar and legend dot colour. */
  color: string;
}

/** Legend column of the wide hours card (dot, label and hours of the longer line) plus its gap. */
const HOURS_LEGEND_PX = 128;

@Component({
  selector: 'app-game-detail',
  imports: [
    ScrollParallax,
    RouterLink,
    TranslatePipe,
    Navbar,
    HoursPipe,
    RatingPipe,
    RatingTonePipe,
    PlatformLabel,
    RunRow,
    GameCover,
    SectionHeader,
    Skeleton,
    StatCard,
    StatusPill,
    GameEditDialog,
    AddDlcDialog,
    UpcomingBadge,
    CategoryBadge,
    GenreChips,
    GameDiaryDays,
    OnlinePlaytimeCard,
    CoverViewer,
    TitleClamp,
    LucideDynamicIcon,
  ],
  providers: [OnlinePlaytimeStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-detail.html',
  styleUrls: ['./game-detail.css', '../../../shared/ui/platinum-glow.css'],
})
export class GameDetail {
  protected readonly icons = ICONS;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly gameService = inject(GameService);
  private readonly cache = inject(UserDataCache);
  private readonly experienceService = inject(ExperienceService);
  private readonly online = inject(OnlinePlaytimeStore);
  private readonly platformService = inject(PlatformService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  private readonly translate = inject(TranslateService);
  protected readonly preferences = inject(PreferencesService);

  protected readonly statIcons = {
    runs: ICONS.play,
    hours: ICONS.clock,
    rating: ICONS.star,
    best: ICONS.award,
    platinum: ICONS.platinum,
    fullCompletion: ICONS.badgeCheck,
  };

  /** Hero figure size: shrinks long values to the cell width instead of cutting them. */
  protected readonly figureSize = (value: string | number, reservePx = 0): string =>
    figureFontSize(String(value), reservePx);

  /** Room kept beside the hours figure for the legend (campaign / online, base game / DLC) of the wide hours card. */
  protected readonly hoursLegendPx = HOURS_LEGEND_PX;

  readonly gameId = signal(0);
  readonly game = signal<Game | null>(null);
  /** `null` while loading. */
  readonly experiences = signal<Experience[] | null>(null);
  readonly onlinePlaytime = this.online.onlinePlaytime;
  readonly sagaGames = signal<Game[]>([]);
  /** DLCs of this game (when it is a base game), in release order. */
  readonly dlcGames = signal<Game[]>([]);
  readonly loadError = signal(false);
  readonly editing = signal(false);
  /** The "Añadir DLC" dialog (link a game the user has) is open. */
  readonly addingDlc = signal(false);
  /** The new game form is open to create a DLC of this game. */
  readonly creatingDlc = signal(false);
  /** Library games that are not DLCs themselves can have DLCs: their page offers to add one. */
  protected readonly canHaveDlcs = computed(() => {
    const game = this.game();
    return !!game && game.reviewStatus === 'CONFIRMED' && !isDlc(game);
  });
  /** The hero cover is open in the fullscreen viewer. */
  protected readonly gameRating = gameRating;
  readonly coverOpen = signal(false);
  protected readonly runs = computed(() => [...(this.experiences() ?? [])].sort(byRecencyDesc));

  /** Run ratings plus the online general rating: the same set the library's ratings use. */
  protected readonly ratings = computed(() =>
    [...this.runs().map((r) => r.rating), this.onlinePlaytime()?.generalRating ?? null].filter(
      (r): r is number => r !== null,
    ),
  );

  /**
   * Hours are summed here from the loaded runs and online playtime (not read from the game's
   * totalHours aggregate, which already includes both) so the card stays current after a run or the
   * online card is saved.
   */
  protected readonly stats = computed(() => {
    const runs = this.runs();
    const ratings = this.ratings();
    const runHours = runs.reduce((sum, r) => sum + (r.hours ?? 0), 0);
    const onlineHours = this.onlinePlaytime()?.totalHours ?? 0;
    return {
      runs: runs.length,
      runHours,
      onlineHours,
      totalHours: runHours + onlineHours,
      avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
      bestRating: ratings.length ? Math.max(...ratings) : null,
      // Hybrid games light the tiles from either source: a run or the online playtime.
      platinum: runs.some((r) => r.platinum) || !!this.onlinePlaytime()?.platinum,
      fullCompletion: runs.some((r) => r.fullCompletion) || !!this.onlinePlaytime()?.fullCompletion,
    };
  });

  /** Hours of the DLCs (their runs and online time), added to a base game's total. */
  protected readonly dlcHours = computed(() => this.dlcGames().reduce((sum, d) => sum + (d.totalHours ?? 0), 0));

  /** Hours card figure: the game's own hours plus, on a base game, its DLCs' hours. */
  protected readonly hoursFigure = computed(() => this.stats().totalHours + this.dlcHours());

  /**
   * Any run or the online playtime earned the platinum (or the API says the game has one): the
   * Platinum tile lights up.
   */
  protected readonly platinum = computed(() => this.stats().platinum || !!this.game()?.hasPlatinum);

  /** Same sources as `platinum`, for the 100% tile. Independent of platinum. */
  protected readonly fullCompletion = computed(() => this.stats().fullCompletion || !!this.game()?.hasFullCompletion);

  /** Highlighted only when there is something to compare against. */
  protected readonly bestRunId = computed(() => {
    const runs = this.runs();
    const best = this.stats().bestRating;
    if (runs.length < 2 || best === null) {
      return null;
    }
    return runs.find((r) => r.rating === best)?.id ?? null;
  });

  /**
   * Union of the loaded runs' platforms and the online platforms, in catalog order (the API aggregate
   * until the runs load, so the header does not flicker).
   */
  protected readonly platforms = computed<PlatformRef[]>(() => {
    const fromApi = this.game()?.platformRefs ?? [];
    const local = distinctPlatformRefs([
      ...this.runs().map((r) => ({ id: r.platformId, name: r.platformName, color: r.platformColor })),
      ...(this.onlinePlaytime()?.platforms ?? []),
    ]);
    if (this.experiences() === null || !local.length) {
      return fromApi;
    }
    return orderPlatformRefsLike(local, this.platformService.platforms() ?? fromApi);
  });

  /** ONLINE games are tracked through online playtime only: no "new run" entry points. */
  protected readonly canAddRun = computed(() => this.game()?.category !== 'ONLINE');

  /**
   * ONLINE games are tracked through online playtime only: their stats skip runs and best rating, and
   * show the online platinum / 100% next to the hours and rating.
   */
  protected readonly isOnlineGame = computed(() => this.game()?.category === 'ONLINE');

  /** The online general rating, the "Nota" of an ONLINE game. */
  protected readonly onlineRating = computed(() => this.onlinePlaytime()?.generalRating ?? null);

  /**
   * Campaign vs online split under the total: HYBRID games, and ONLINE ones only when some runs exist
   * (older data); a split of "0 h campaign" says nothing for a pure online game.
   */
  private readonly showOnlineSplit = computed(() => {
    const category = this.game()?.category;
    return category === 'HYBRID' || (category === 'ONLINE' && this.stats().runHours > 0);
  });

  /** The hours card goes wide with a bar and legend: campaign / online split, or a base game with DLCs. */
  protected readonly showHoursBreakdown = computed(() => this.showOnlineSplit() || this.dlcGames().length > 0);

  /**
   * Parts of the hours card's bar and legend. A base game with DLCs splits its total into its own hours
   * and the DLCs'; the game's own hours split into campaign and online when it has both.
   */
  protected readonly hoursSegments = computed<HoursSegment[]>(() => {
    const { runHours, onlineHours, totalHours } = this.stats();
    const dlcHours = this.dlcHours();
    const total = totalHours + dlcHours;
    const share = (hours: number) => (total > 0 ? Math.round((hours / total) * 1000) / 10 : 0);
    const own: HoursSegment[] = this.showOnlineSplit()
      ? [
          { key: 'campaign', labelKey: 'game.stats.campaign', hours: runHours, share: share(runHours), color: 'bg-brand-light' },
          { key: 'online', labelKey: 'game.stats.online', hours: onlineHours, share: share(onlineHours), color: 'bg-text-2' },
        ]
      : [{ key: 'base', labelKey: 'game.dlc.baseGame', hours: totalHours, share: share(totalHours), color: 'bg-brand-light' }];
    if (!this.dlcGames().length) {
      return own;
    }
    return [...own, { key: 'dlc', labelKey: 'game.dlc.title', hours: dlcHours, share: share(dlcHours), color: 'bg-gold' }];
  });

  /**
   * Grid classes of the stats section and of each card. Without the campaign / online split every
   * card takes one cell. With it, the hours card goes wide (figure left, bar + legend right) so it is
   * as tall as its neighbours, and the other cards still form even rows:
   * - HYBRID: phones hours alone, then runs / average / best three across and 100% / platinum two
   *   across; tablets hours + runs + average, then best / 100% / platinum; wide screens one row with
   *   the hours card two cells wide.
   * - ONLINE with runs: phones hours alone, then rating / 100% / platinum three across; tablets two by
   *   two; desktops one row with the hours card two cells wide.
   */
  protected readonly statsGrid = computed<StatsGrid>(() => {
    const online = this.isOnlineGame();
    if (!this.showHoursBreakdown()) {
      return online ? PLAIN_ONLINE_GRID : PLAIN_GRID;
    }
    return online ? WIDE_HOURS_ONLINE_GRID : WIDE_HOURS_HYBRID_GRID;
  });

  protected readonly upcoming = computed(() => {
    const game = this.game();
    return !!game && isUpcoming(game);
  });

  protected readonly platformNames = computed(() =>
    this.platforms()
      .map((p) => platformDisplayName(p.name, this.translate))
      .join(', '),
  );

  /** Display names, sorted so the order is stable everywhere (the API returns genres as an unordered set). */
  protected readonly genres = computed(() =>
    (this.game()?.genres ?? []).map((g) => formatGenreName(g.name)).sort((a, b) => a.localeCompare(b, 'es')),
  );

  protected readonly sagaPosition = computed(() => {
    const games = this.sagaGames();
    const index = games.findIndex((g) => g.id === this.gameId());
    return index >= 0 ? { index: index + 1, total: games.length } : null;
  });

  constructor() {
    // The tiles also come from the runs: a cleared online flag must not leave them lit.
    this.online.flagsSaved$.pipe(takeUntilDestroyed()).subscribe((saved) => {
      const runs = this.runs();
      this.game.update(
        (game) =>
          game && {
            ...game,
            hasPlatinum: saved.platinum || runs.some((r) => r.platinum),
            hasFullCompletion: saved.fullCompletion || runs.some((r) => r.fullCompletion),
          },
      );
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.load(Number(params.get('id')));
    });

    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(({ experience }) => {
      if (experience.gameId === this.gameId()) {
        this.loadRuns();
      }
    });
  }

  private load(id: number): void {
    this.gameId.set(id);
    this.game.set(null);
    this.experiences.set(null);
    this.sagaGames.set([]);
    this.dlcGames.set([]);
    this.loadError.set(false);
    this.editing.set(false);
    this.coverOpen.set(false);

    // Requests that only need the id start alongside the game instead of after it: the platform
    // catalog (cached after the first load) and the online playtime (ignored for SINGLEPLAYER games).
    this.platformService.load().subscribe({ error: () => {} });
    this.online.prefetch(id);

    // Stale-while-revalidate: coming from the library or the dashboard the game is already in the
    // cached list, so the hero renders at once; findById then refreshes it.
    const seeded = this.gameService.cachedById(id);
    if (seeded) {
      this.game.set(seeded);
      this.online.load(seeded);
      this.loadSaga(seeded);
      this.loadDlcs(seeded);
    }

    // Every handler checks the id: a late answer for the previous game must not overwrite this one,
    // nor an answer requested before a local write (the seed lets the user edit while it loads).
    const writes = this.online.localWrites;
    const stale = (): boolean => id !== this.gameId() || writes !== this.online.localWrites;
    this.gameService.findById(id).subscribe({
      next: (game) => {
        if (stale()) return;
        const previous = this.game();
        this.game.set(game);
        // After a seed, only reload what the fresh game changes (the online card keeps its edits).
        if (!previous || previous.category !== game.category) this.online.load(game);
        if (!previous || previous.sagaId !== game.sagaId) this.loadSaga(game);
        if (!previous || previous.parentGameId !== game.parentGameId) this.loadDlcs(game);
      },
      error: (error: unknown) => {
        if (stale()) return;
        const gone = error instanceof HttpErrorResponse && error.status === 404;
        // Deleted elsewhere: the cached lists (library, dashboard) must not keep showing it.
        if (gone) this.cache.invalidateAll();
        // A seeded game stays on a failed refresh, unless the game no longer exists.
        if (!this.game() || gone) {
          this.game.set(null);
          this.loadError.set(true);
        }
      },
    });
    this.loadRuns();
  }

  private loadRuns(): void {
    const id = this.gameId();
    this.experienceService.findAllByGame(id).subscribe({
      next: (runs) => {
        if (id === this.gameId()) {
          this.experiences.set(runs);
        }
      },
      error: () => {
        if (id === this.gameId()) {
          this.experiences.set([]);
        }
      },
    });
  }

  /** DLCs come from the user's game list too: the games whose base game is this one. A DLC has none. */
  private loadDlcs(game: Game): void {
    if (isDlc(game)) {
      this.dlcGames.set([]);
      return;
    }
    const id = game.id;
    this.gameService.findAll().subscribe({
      next: (games) => {
        if (id === this.gameId() && !isDlc(this.game() ?? game)) {
          this.dlcGames.set(dlcIndex(games).get(id) ?? []);
        }
      },
      error: () => {},
    });
  }

  /**
   * Sibling games come from the user's game list (the saga endpoints only return names). DLCs are
   * part of their base game, not saga games of their own.
   */
  private loadSaga(game: Game): void {
    if (game.sagaId === null) {
      return;
    }
    const id = game.id;
    this.gameService.findAll().subscribe({
      next: (games) => {
        if (id === this.gameId() && this.game()?.sagaId === game.sagaId) {
          this.sagaGames.set(games.filter((g) => g.sagaId === game.sagaId && !isDlc(g)).sort(byRelease));
        }
      },
      error: () => {},
    });
  }

  protected runMeta(run: Experience): string {
    const locale = this.translate.currentLang() === 'en' ? 'en-US' : 'es-ES';
    return [
      platformDisplayName(run.platformName, this.translate),
      formatRunPeriod(run.startDate, run.endDate, locale) ?? (run.year ? String(run.year) : null),
      run.replay ? (this.translate.instant('run.replay') as string) : null,
    ]
      .filter((part) => !!part)
      .join(' · ');
  }

  protected releaseDate(game: Game): string {
    return formatDayMonthYear(game.releaseDate);
  }

  protected newRun(): void {
    if (!this.canAddRun()) {
      return;
    }
    this.runFormLauncher.openNewRun(this.gameId());
  }

  protected onGameSaved(game: Game): void {
    this.online.localWrites++;
    // Becoming (or no longer being) a DLC also changes whether the game is listed in its saga.
    const sagaChanged = game.sagaId !== this.game()?.sagaId || isDlc(game) !== isDlc(this.game() ?? game);
    this.game.set(game);
    this.editing.set(false);
    if (sagaChanged) {
      this.sagaGames.set([]);
      this.loadSaga(game);
    } else {
      this.sagaGames.update((list) => list.map((g) => (g.id === game.id ? game : g)).sort(byRelease));
    }
    this.online.load(game);
    this.loadDlcs(game);
  }

  protected openNewDlc(): void {
    this.addingDlc.set(false);
    this.creatingDlc.set(true);
  }

  /** A game became (or was created as) a DLC of this one: it joins the DLC section and the hours. */
  protected onDlcAdded(): void {
    this.addingDlc.set(false);
    this.creatingDlc.set(false);
    const game = this.game();
    if (game) this.loadDlcs(game);
  }

  protected onGameDeleted(): void {
    this.editing.set(false);
    this.router.navigate(['/games']);
  }
}
