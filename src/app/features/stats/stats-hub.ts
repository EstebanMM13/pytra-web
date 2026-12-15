import { ChangeDetectionStrategy, Component, computed, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, combineLatest, concat, map, of, startWith, switchMap } from 'rxjs';
import { Game } from '../../core/models/game.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import {
  DEVELOPER_MIN_RATED_GAMES,
  DEVELOPER_RANKING_LIMIT,
  STATS_RANKING_LIMIT,
  StatsService,
} from '../../core/services/stats.service';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ICONS } from '../../shared/ui/icons';
import { RecentBarChart } from '../../shared/ui/recent-bar-chart';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatCard } from '../../shared/ui/stat-card';
import { mergePlayModes } from '../../shared/utils/play-modes';
import { ratingTone } from '../../shared/utils/rating-tone';
import { todayIso } from '../../shared/utils/run-dates';
import { yearHourBars } from '../../shared/utils/year-bars';
import { DIARY_LEVEL_CLASS } from '../diary/diary.logic';
import { MAX_STACK_COVERS, StatsCoverStack } from './stats-cover-stack';
import { statsFormat } from './stats-format';
import { genreProfiles, genreShareBase, inGenre } from './stats-genres.logic';
import { STATS_HERO_RADIUS, StatsHero } from './stats-hero';
import { StatsHubCard } from './stats-hub-card';
import { StatsHubRuns } from './stats-hub-runs';
import { statsLibrary } from './stats-library';
import { STATS_BRAND, STATS_BRAND_MUTED, STATS_GOLD, STATS_TRIED } from './stats-palette';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsMonthHours } from './stats-month-hours';
import { StatsYearBest } from './stats-year-best';
import { StatsYearNotes } from './stats-year-notes';
import { gotyCoverUrl, yearGameHours, yearHighlight, yearOnline } from './stats-year.logic';
import { sagaProgress } from './stats-sagas.logic';
import {
  CoverRef,
  byDeveloper,
  columnHeights,
  histogramColumns,
  recentDays,
  sagaTeaser,
  shareSlices,
  shares,
  leaderCovers,
  topCovers,
  percentFormat,
  withArt,
  yearsOverview,
} from './stats.logic';

/**
 * Days drawn in the activity card's strip: fixed-size cells right-aligned, so a wider card shows
 * more of the most recent days and the oldest are clipped. Enough to fill the widest strip (the
 * full-width card of a tablet, about nine weeks); a phone and the half-row desktop card show
 * about four weeks.
 */
const ACTIVITY_STRIP_DAYS = 70;
/** Shortest drawn bar (percent) of the ratings teaser, so a small count still shows. */
const RATING_MIN_BAR_PERCENT = 6;
/** Slices of the share bars before the rest is grouped. */
const SHARE_SLICES = 4;
/** Studios of the studios card's fallback bars. */
const TOP_STUDIOS = 3;

/** Strength (percent of the card accent) of each ranked slice, the first the strongest. */
const RANK_ACCENT_PERCENT = [100, 70, 48, 30, 18];

/** The card accent (`--hub-accent`, set by the card) at the strength of the `rank`-th slice. */
function accentShade(rank: number): string {
  const percent = RANK_ACCENT_PERCENT[Math.min(rank, RANK_ACCENT_PERCENT.length - 1)];
  return `color-mix(in srgb, var(--hub-accent) ${percent}%, transparent)`;
}

/** Share slices of the biggest items, shaded from the card accent down (one colour reads best). */
function accentSlices(items: readonly { key: string | number; value: number }[]) {
  return shareSlices(
    items.map((item) => ({ ...item, name: '', color: '' })),
    SHARE_SLICES,
    { name: '', color: '' },
  ).map((slice, i) => ({ ...slice, color: accentShade(i) }));
}

/**
 * A teaser's data: `undefined` while loading, null when the request failed. `request` reads the
 * period, so a new period loads again (loading first); a run saved elsewhere (the "+" menu) reloads
 * too, like the sections, the cache serving the previous value meanwhile. Created in an injection
 * context.
 */
function teaser<T>(request: () => Observable<T>) {
  const saved$ = inject(RunFormLauncher).saved$;
  return toSignal<T | null | undefined>(
    // A new value whenever a signal the request reads (the period) changes.
    toObservable(computed(() => (request(), {}))).pipe(
      switchMap(() =>
        concat(
          of(undefined),
          saved$.pipe(
            startWith(null),
            switchMap(() => untracked(request).pipe(catchError(() => of(null)))),
          ),
        ),
      ),
    ),
    { initialValue: undefined },
  );
}

/** Runs and online hours of the hero's split bar: each part and the online share (0–1). */
function hoursSplit(runs: number, online: number): { runs: number; online: number; share: number } {
  const total = runs + online;
  return { runs, online, share: total > 0 ? online / total : 0 };
}

/** The three tinted tiles of the hero: platinums, 100% completions and the average rating. */
function heroTiles(platinums: number, full: number, rating: number | null, ratingText: string) {
  return [
    {
      key: 'platinums',
      label: 'years.stats.platinums',
      icon: ICONS.trophy,
      tone: 'platinum-tile',
      value: String(platinums),
      valueClass: platinums ? 'text-platinum' : 'text-muted',
    },
    {
      key: 'full',
      label: 'stats.hub.hero.fullCompletions',
      icon: ICONS.badgeCheck,
      tone: 'completion-tile',
      value: String(full),
      valueClass: full ? 'text-completion' : 'text-muted',
    },
    {
      key: 'rating',
      label: 'years.stats.avgRating',
      icon: ICONS.star,
      tone: 'gold-tile',
      value: ratingText,
      valueClass: 'font-mono ' + (rating ? ratingTone(rating) : 'text-muted'),
    },
  ] as const;
}

/**
 * Stats summary (`/stats`), the stats area's first tab: one template for any period. The hero with
 * the period's hours and figures, the best of the year (a year), the hours per year (all time; each
 * opens its year) or per month (a year), how you play (activity, time to finish, ratings), the number
 * one of each ranking, and with a year its notes and a link to its runs. Every teaser follows the
 * period; they come from small cached endpoints fetched in parallel, the same calls (and cache
 * entries) the other pages use.
 */
@Component({
  selector: 'app-stats-hub',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    NgTemplateOutlet,
    Skeleton,
    StatCard,
    StatsCoverStack,
    StatsHero,
    StatsHubCard,
    StatsHubRuns,
    StatsLayout,
    StatsMonthHours,
    StatsYearBest,
    StatsYearNotes,
    RecentBarChart,
    SectionHeader,
    TranslatePipe,
    TranslatePluralPipe,
    HoursPipe,
    RatingPipe,
    RatingTonePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-hub.html',
})
export class StatsHub {
  protected readonly icons = ICONS;
  protected readonly period = statsPeriod();
  protected readonly gold = STATS_GOLD;
  protected readonly heroRadius = STATS_HERO_RADIUS;
  protected readonly levelClass = DIARY_LEVEL_CLASS;
  private readonly stats = inject(StatsService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  private readonly format = statsFormat();

  /** All time: the last 12 months, like the Habits activity (one cached request); a year: that year. */
  protected readonly activity = teaser(() => {
    const year = this.period.year();
    return year === null ? this.stats.getRecentActivity() : this.stats.getActivity(year);
  });
  protected readonly byYear = teaser(() => this.stats.getByYear());
  /** All-time totals, like the dashboard: every run (dated or not) plus every online hour. */
  private readonly summary = teaser(() => (this.period.year() === null ? this.stats.getSummary() : of(null)));
  /** The picked year's summary (null for all time): its hero, best games, number ones and notes. */
  protected readonly yearSummary = teaser(() => {
    const year = this.period.year();
    return year === null ? of(null) : this.stats.getYearSummary(year);
  });
  protected readonly bySaga = teaser(() => this.stats.getBySaga(this.period.year()));
  protected readonly platforms = teaser(() => this.stats.getByPlatform(this.period.year()));
  // Same parameters as the studios section: one shared cache entry.
  protected readonly developers = teaser(() =>
    this.stats.getByDeveloper(this.period.year(), DEVELOPER_RANKING_LIMIT, DEVELOPER_MIN_RATED_GAMES),
  );
  protected readonly completion = teaser(() => this.stats.getCompletion(this.period.year()));
  private readonly ratings = teaser(() => this.stats.getRatings(this.period.year()));
  private readonly byGenre = teaser(() => this.stats.getByGenre(this.period.year()));
  // The games ranking's all-time lists (one shared cache entry each); a year's come from its summary.
  private readonly mostPlayed = teaser(() =>
    this.period.year() === null
      ? combineLatest([
          this.stats.getMostPlayedSingleplayer(STATS_RANKING_LIMIT),
          this.stats.getMostPlayedOnline(STATS_RANKING_LIMIT),
        ]).pipe(map(([single, online]) => mergePlayModes(single, online)))
      : of(null),
  );
  private readonly topRated = teaser(() =>
    this.period.year() === null ? this.stats.getTopRatedGames(STATS_RANKING_LIMIT) : of(null),
  );
  private readonly today = todayIso();
  private readonly library = statsLibrary();

  /** The library (or the picked year's summary) is still loading: the covers keep their room. */
  protected readonly coversPending = computed(
    () => this.library() === null || (this.period.year() !== null && this.yearSummary() === undefined),
  );

  /**
   * The games the covers come from: the ones played in the period, with their hours in it (runs and
   * online), so a cover never shows a game that was not part of it. Games waiting for review are left
   * out, like in the rankings.
   */
  private readonly playedGames = computed<readonly Game[]>(() => {
    const games = (this.library() ?? []).filter((g) => g.reviewStatus !== 'PENDING_REVIEW');
    if (this.period.year() === null) return games.filter((g) => (g.totalHours ?? 0) > 0 || (g.experienceCount ?? 0) > 0);
    const summary = this.yearSummary();
    if (!summary) return [];
    const hours = yearGameHours(summary);
    return games.filter((g) => hours.has(g.id)).map((g) => ({ ...g, totalHours: hours.get(g.id) }));
  });

  /**
   * The hero: the period's hours, where they went (runs and online) and a line about the period, with
   * its runs by outcome and three tiles (platinums, 100%, rating) along the bottom, beside the covers
   * of the cards' number ones. All time: run plus online hours from the summary, so it matches the
   * dashboard (the years leave out undated runs and online hours not logged in the diary; null when it
   * failed: the figure shows a dash, like the cards), the first year played and how many. A year: its
   * summary's hours, the change against the year before, the record it holds, if any, and its game of
   * the year's cover behind. `undefined` while loading.
   */
  protected readonly hero = computed(() => (this.period.year() === null ? this.allTimeHero() : this.yearHero()));

  private readonly allTimeHero = computed(() => {
    const years = this.byYear();
    const summary = this.summary();
    if (years === undefined || summary === undefined) return undefined;
    const played = (years ?? []).filter((y) => y.totalHours > 0);
    return {
      hours: summary ? summary.totalSingleplayerHours + summary.totalOnlineHours : null,
      since: played.length ? { year: Math.min(...played.map((y) => y.year)), count: played.length } : null,
      highlight: null,
      change: null,
      backdrop: null,
      covers: this.heroCovers(),
      split: summary && summary.totalOnlineHours > 0 ? hoursSplit(summary.totalSingleplayerHours, summary.totalOnlineHours) : null,
      runs: summary
        ? { total: summary.totalExperiences, games: summary.totalGames, counts: summary }
        : null,
      tiles: summary
        ? heroTiles(
            summary.totalPlatinums,
            summary.totalFullCompletions,
            summary.averageRating,
            this.format.rating(summary.averageRating),
          )
        : [],
    };
  });

  private readonly yearHero = computed(() => {
    const s = this.yearSummary();
    if (s === undefined) return undefined;
    if (s === null) {
      return { hours: null, since: null, highlight: null, change: null, backdrop: null, covers: [], split: null, runs: null, tiles: [] };
    }
    const online = yearOnline(s);
    return {
      hours: s.totalHours,
      since: null,
      highlight: yearHighlight(s, this.byYear() ?? []),
      change: this.yearChange(s.year, s.totalHours),
      backdrop: gotyCoverUrl(s),
      covers: this.heroCovers(),
      split: online ? hoursSplit(online.runHours, online.hours) : null,
      runs: {
        total: s.experienceCount,
        games: new Set(s.experiences.map((run) => run.gameId)).size,
        counts: { ...s, inProgressCount: s.experiences.filter((run) => run.status === 'EN_CURSO').length },
      },
      tiles: heroTiles(s.platinumCount, s.fullCompletionCount, s.averageRating, this.format.rating(s.averageRating)),
    };
  });

  /** The hours against the year before (a signed percent and that year), null without hours then. */
  private yearChange(year: number, hours: number): { text: string; up: boolean; year: number } | null {
    const before = (this.byYear() ?? []).find((y) => y.year === year - 1);
    if (!before || before.totalHours <= 0) return null;
    const ratio = (hours - before.totalHours) / before.totalHours;
    const sign = ratio > 0 ? '+' : ratio < 0 ? '−' : '';
    return { text: sign + percentFormat(this.format.locale())(Math.abs(ratio)), up: ratio >= 0, year: year - 1 };
  }

  /** A year with nothing to show (no runs, no hours): the best of the year makes room for a call to play. */
  protected readonly emptyYear = computed(() => {
    const s = this.yearSummary();
    return !!s && s.experienceCount === 0 && !s.totalHours && !s.onlineHours;
  });

  /** The years with data before and after the picked one, for the title's arrows (null at the ends). */
  protected readonly yearSteps = computed(() => {
    const year = this.period.year();
    const years = this.period.years() ?? [];
    if (year === null) return null;
    const older = years.filter((y) => y < year);
    const newer = years.filter((y) => y > year);
    return {
      previous: older.length ? Math.max(...older) : null,
      next: newer.length ? Math.min(...newer) : null,
    };
  });

  /** Best year, mean per year and years played, beside the hours by year chart; null while loading or without years. */
  protected readonly yearsOverview = computed(() => yearsOverview(this.byYear() ?? []));

  /**
   * The hero's covers: the number one of the most played game, genre, saga and studio cards, then
   * the period's most played games when some is missing or repeated.
   */
  private readonly heroCovers = computed(() => {
    return leaderCovers(
      [this.coverOf(this.topPlayed()?.gameId)[0], this.topGenre()?.covers[0], this.sagaCovers()[0], this.studioCovers()[0]],
      topCovers(this.playedGames(), (g) => (g.totalHours ?? 0) > 0, MAX_STACK_COVERS),
      MAX_STACK_COVERS,
    );
  });

  /** A game's cover (from the cached library), none when unknown. */
  private coverOf(gameId: number | null | undefined): CoverRef[] {
    return gameId ? withArt(topCovers(this.library() ?? [], (g) => g.id === gameId, 1)) : [];
  }

  /**
   * The most played game (runs and online hours together, like "All" in the games ranking) and the best
   * rated one: the first of their rankings, all time; the first of the year summary's, with a year.
   */
  protected readonly topPlayed = computed(() => {
    if (this.period.year() === null) {
      const games = this.mostPlayed();
      return games ? (games[0] ?? null) : games;
    }
    const summary = this.yearSummary();
    if (!summary) return summary;
    const online = (summary.onlineGames ?? []).map((g) => ({ gameId: g.gameId, gameName: g.gameName, totalHours: g.hours }));
    return mergePlayModes(summary.mostPlayed, online)[0] ?? null;
  });
  protected readonly bestRated = computed(() => {
    if (this.period.year() === null) {
      const games = this.topRated();
      return games ? (games[0] ?? null) : games;
    }
    const summary = this.yearSummary();
    if (!summary) return summary;
    const top = summary.topRated[0];
    return top ? { gameId: top.gameId, gameName: top.gameName, rating: top.avgRating } : null;
  });
  protected readonly topPlayedCover = computed(() => this.coverOf(this.topPlayed()?.gameId));
  protected readonly bestRatedCover = computed(() => this.coverOf(this.bestRated()?.gameId));

  /** The most played genre and its share of all the hours (genres overlap: a share, not a slice). */
  protected readonly topGenre = computed(() => {
    const genres = this.byGenre();
    if (genres === undefined) return undefined;
    // The genres section's ranking and share base, so the hub and the section agree.
    const base = genreShareBase(this.library(), this.byYear() ?? [], this.period.year());
    const top = genreProfiles(genres ?? [], [], [], base, formatGenreName)[0];
    if (!top || top.hours <= 0) return null;
    return {
      ...top,
      percent: base > 0 ? percentFormat(this.format.locale())(top.share) : null,
      covers: withArt(topCovers(this.playedGames(), inGenre(top.genreId), MAX_STACK_COVERS)),
    };
  });

  /** Hours of the most played genres, shaded from the accent down. */
  protected readonly genreSlices = computed(() =>
    accentSlices((this.byGenre() ?? []).map((g) => ({ key: g.genreId, value: g.totalHours }))),
  );

  /** The most played saga's progress (games played of its games), from the library. */
  protected readonly sagaPlayed = computed(() => {
    const top = this.sagas()?.top;
    const games = this.library();
    if (!top || !games) return null;
    return sagaProgress(games).find((s) => s.sagaId === top.sagaId) ?? null;
  });

  /** Covers of the most played saga's games played in the period. */
  protected readonly sagaCovers = computed(() => {
    const top = this.sagas()?.top;
    return top ? withArt(topCovers(this.playedGames(), (g) => g.sagaId === top.sagaId, MAX_STACK_COVERS)) : [];
  });

  /** Covers of the most played studio's games played in the period. */
  protected readonly studioCovers = computed(() => {
    const top = this.topDeveloper();
    return top ? withArt(topCovers(this.playedGames(), byDeveloper(top.developer), MAX_STACK_COVERS)) : [];
  });

  protected readonly sagas = computed(() => {
    const stats = this.bySaga();
    return stats ? sagaTeaser(stats) : stats;
  });
  protected readonly topPlatform = computed(() => {
    const stats = this.platforms();
    return stats ? (stats.platforms.find((p) => p.hours > 0) ?? null) : stats;
  });
  protected readonly topDeveloper = computed(() => {
    const stats = this.developers();
    return stats ? (stats.topByHours[0] ?? null) : stats;
  });
  protected readonly medianDays = computed(() => {
    const median = this.completion()?.timeToFinish.medianDays;
    return median === null || median === undefined ? null : Math.round(median);
  });

  /** The mean rating and its sample, null when nothing is rated (or the load failed). */
  protected readonly ratingsTeaser = computed(() => {
    const stats = this.ratings();
    if (stats === undefined) return undefined;
    return stats && stats.mean !== null ? { mean: stats.mean, count: stats.ratedCount } : null;
  });

  protected newRun(): void {
    this.runFormLauncher.openNewRun();
  }

  protected platformName(name: string): string {
    return this.format.platform(name);
  }

  // Teaser visuals: empty when there is nothing to draw (the card keeps the room).

  /** Heat level of the last days, oldest first: up to today, or up to the end of a past year. */
  protected readonly activityStrip = computed(() => {
    const activity = this.activity();
    const end = activity?.to && activity.to < this.today ? activity.to : this.today;
    return recentDays(activity?.days ?? [], end, ACTIVITY_STRIP_DAYS);
  });

  /** Hours per year, each bar opening its year; null while loading. */
  protected readonly yearBars = computed(() => {
    const years = this.byYear();
    return years === undefined ? null : yearHourBars((years ?? []).filter((y) => y.totalHours > 0), this.format.locale());
  });

  /** Hours of the biggest sagas, shaded from the accent down (when the library has no covers). */
  protected readonly sagaSlices = computed(() =>
    accentSlices(
      (this.bySaga() ?? []).filter((s) => s.sagaId !== null).map((s) => ({ key: s.sagaId!, value: s.totalHours })),
    ),
  );

  /** Hours of the most played platforms, shaded from the accent down (no legend: one colour reads best). */
  protected readonly platformSlices = computed(() =>
    accentSlices((this.platforms()?.platforms ?? []).map((p) => ({ key: p.platformId, value: p.hours }))),
  );

  /** The top studios by hours, as bars scaled to the first (when the library has no covers). */
  protected readonly studioBars = computed(() => {
    const top = (this.developers()?.topByHours ?? []).slice(0, TOP_STUDIOS);
    const ratios = shares(top.map((d) => d.hours));
    return top.map((d, i) => ({ key: i, width: ratios[i] * 100, color: accentShade(i) }));
  });

  /** Completed, abandoned and tried runs as share-bar slices; empty before any of them. */
  protected readonly habitSlices = computed(() => {
    const c = this.completion();
    const counts = { completed: c?.completedCount ?? 0, abandoned: c?.abandonedCount ?? 0, tried: c?.triedCount ?? 0 };
    const total = counts.completed + counts.abandoned + counts.tried;
    if (total === 0) return [];
    return [
      { key: 'completed', share: counts.completed / total, color: STATS_BRAND },
      { key: 'abandoned', share: counts.abandoned / total, color: STATS_BRAND_MUTED },
      { key: 'tried', share: counts.tried / total, color: STATS_TRIED },
    ].filter((slice) => slice.share > 0);
  });

  /** Whole-point rating columns (heights 0..100). */
  protected readonly ratingBars = computed(() => {
    const histogram = this.ratings()?.histogram ?? [];
    return histogram.length ? columnHeights(histogramColumns(histogram, true).map((c) => c.count), RATING_MIN_BAR_PERCENT) : [];
  });
}
