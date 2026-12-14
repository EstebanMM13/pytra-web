import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, startWith, switchMap } from 'rxjs';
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
import { todayIso } from '../../shared/utils/run-dates';
import { yearHourBars } from '../../shared/utils/year-bars';
import { DIARY_LEVEL_CLASS } from '../diary/diary.logic';
import { MAX_STACK_COVERS, StatsCoverStack } from './stats-cover-stack';
import { StatsEyebrow } from './stats-eyebrow';
import { statsFormat } from './stats-format';
import { genreProfiles, genreShareBase, inGenre } from './stats-genres.logic';
import { STATS_HERO_RADIUS, StatsHero } from './stats-hero';
import { StatsHubCard } from './stats-hub-card';
import { statsLibrary } from './stats-library';
import { STATS_BRAND, STATS_BRAND_MUTED, STATS_GOLD, STATS_TRIED } from './stats-palette';
import { StatsPill } from './stats-pill';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsYearReview } from './stats-year-review';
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
 * A teaser's data: `undefined` while loading, null when the request failed. Reloaded when a run is
 * saved elsewhere (the "+" menu), like the sections; the cache serves the previous value meanwhile.
 * Created in an injection context.
 */
function teaser<T>(request: () => Observable<T>) {
  const saved$ = inject(RunFormLauncher).saved$;
  return toSignal<T | null | undefined>(
    saved$.pipe(
      startWith(null),
      switchMap(() => request().pipe(catchError(() => of(null)))),
    ),
    { initialValue: undefined },
  );
}

/** Runs and online hours of the hero's split bar: each part and the online share (0–1). */
function hoursSplit(runs: number, online: number): { runs: number; online: number; share: number } {
  const total = runs + online;
  return { runs, online, share: total > 0 ? online / total : 0 };
}

/**
 * Stats summary (`/stats`), the stats area's first tab. With a year picked, that year in review
 * (`StatsYearReview`); all time: the total hours, the hours per
 * year (each opens its year), the number one of each ranking and how you play (streak, time to
 * finish, ratings). The teasers come from small cached endpoints fetched in parallel, the same
 * calls (and cache entries) the other pages use.
 */
@Component({
  selector: 'app-stats-hub',
  imports: [
    RouterLink,
    NgTemplateOutlet,
    Skeleton,
    StatsCoverStack,
    StatsEyebrow,
    StatsHero,
    StatsHubCard,
    StatsPill,
    StatsLayout,
    StatsYearReview,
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
  private readonly format = statsFormat();

  /** The last 12 months, like the Habits activity with all time selected (one cached request). */
  protected readonly activity = teaser(() => this.stats.getRecentActivity());
  protected readonly byYear = teaser(() => this.stats.getByYear());
  /** All-time totals, like the dashboard: every run (dated or not) plus every online hour. */
  private readonly summary = teaser(() => this.stats.getSummary());
  protected readonly bySaga = teaser(() => this.stats.getBySaga());
  protected readonly platforms = teaser(() => this.stats.getByPlatform());
  // Same parameters as the studios section: one shared cache entry.
  protected readonly developers = teaser(() =>
    this.stats.getByDeveloper(null, DEVELOPER_RANKING_LIMIT, DEVELOPER_MIN_RATED_GAMES),
  );
  protected readonly completion = teaser(() => this.stats.getCompletion());
  private readonly ratings = teaser(() => this.stats.getRatings());
  private readonly byGenre = teaser(() => this.stats.getByGenre());
  // The games ranking's lists: one shared cache entry each.
  private readonly mostPlayed = teaser(() => this.stats.getMostPlayedSingleplayer(STATS_RANKING_LIMIT));
  private readonly topRated = teaser(() => this.stats.getTopRatedGames(STATS_RANKING_LIMIT));
  private readonly today = todayIso();
  private readonly library = statsLibrary();

  /** The library is still loading: the covers keep their room. */
  protected readonly coversPending = computed(() => this.library() === null);

  /**
   * The hero's all-time summary: run plus online hours from the summary, so it matches the dashboard
   * (the years leave out undated runs and online hours not logged in the diary; null when it failed:
   * the figure shows a dash, like the cards), the first year played, a few counts as pills and the
   * covers of the cards' number ones. `undefined` while the years or the summary load.
   */
  protected readonly hero = computed(() => {
    const years = this.byYear();
    const summary = this.summary();
    if (years === undefined || summary === undefined) return undefined;
    const played = (years ?? []).filter((y) => y.totalHours > 0);
    const format = this.format;
    const games = this.library() ?? [];
    const completed = this.completion()?.completedCount ?? 0;
    const tried = this.completion()?.triedCount ?? 0;
    const sagas = this.sagas()?.count ?? 0;
    return {
      hours: summary ? summary.totalSingleplayerHours + summary.totalOnlineHours : null,
      since: played.length ? Math.min(...played.map((y) => y.year)) : null,
      pills: [
        games.length ? format.plural('common.games', games.length) : null,
        completed ? format.plural('stats.platforms.completed', completed) : null,
        tried ? format.plural('stats.platforms.tried', tried) : null,
        sagas ? format.plural('stats.hub.sagasFigure', sagas) : null,
      ].filter((pill): pill is string => pill !== null),
      covers: this.heroCovers(),
      split: summary && summary.totalOnlineHours > 0 ? hoursSplit(summary.totalSingleplayerHours, summary.totalOnlineHours) : null,
      figures: summary
        ? [
            { key: 'runs', label: 'stats.hub.hero.runs', value: String(summary.totalExperiences ?? 0), rating: undefined },
            { key: 'platinums', label: 'stats.hub.hero.platinums', value: String(summary.totalPlatinums ?? 0), rating: undefined },
            { key: 'full', label: 'stats.hub.hero.fullCompletions', value: String(summary.totalFullCompletions ?? 0), rating: undefined },
            { key: 'rating', label: 'stats.hub.hero.rating', value: format.rating(summary.averageRating), rating: summary.averageRating },
          ]
        : [],
    };
  });

  /** Best year, mean per year and years played, beside the hours by year chart; null while loading or without years. */
  protected readonly yearsOverview = computed(() => yearsOverview(this.byYear() ?? []));

  /**
   * The hero's covers: the number one of the most played game, genre, saga and studio cards, then
   * the most played games when some is missing or repeated.
   */
  private readonly heroCovers = computed(() => {
    const games = this.library() ?? [];
    return leaderCovers(
      [this.coverOf(this.topPlayed()?.gameId)[0], this.topGenre()?.covers[0], this.sagaCovers()[0], this.studioCovers()[0]],
      topCovers(games, (g) => (g.totalHours ?? 0) > 0, MAX_STACK_COVERS),
      MAX_STACK_COVERS,
    );
  });

  /** A game's cover (from the cached library), none when unknown. */
  private coverOf(gameId: number | null | undefined): CoverRef[] {
    return gameId ? withArt(topCovers(this.library() ?? [], (g) => g.id === gameId, 1)) : [];
  }

  /** The most played singleplayer game and the best rated one: the first of their rankings. */
  protected readonly topPlayed = computed(() => {
    const games = this.mostPlayed();
    return games ? (games[0] ?? null) : games;
  });
  protected readonly bestRated = computed(() => {
    const games = this.topRated();
    return games ? (games[0] ?? null) : games;
  });
  protected readonly topPlayedCover = computed(() => this.coverOf(this.topPlayed()?.gameId));
  protected readonly bestRatedCover = computed(() => this.coverOf(this.bestRated()?.gameId));

  /** The most played genre and its share of all the hours (genres overlap: a share, not a slice). */
  protected readonly topGenre = computed(() => {
    const genres = this.byGenre();
    if (genres === undefined) return undefined;
    // The genres section's ranking and share base, so the hub and the section agree.
    const base = genreShareBase(this.library(), this.byYear() ?? []);
    const top = genreProfiles(genres ?? [], [], [], base, formatGenreName)[0];
    if (!top || top.hours <= 0) return null;
    return {
      ...top,
      percent: base > 0 ? percentFormat(this.format.locale())(top.share) : null,
      covers: withArt(topCovers(this.library() ?? [], inGenre(top.genreId), MAX_STACK_COVERS)),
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

  /** Covers of the most played saga's games (from the cached library). */
  protected readonly sagaCovers = computed(() => {
    const top = this.sagas()?.top;
    return top ? withArt(topCovers(this.library() ?? [], (g) => g.sagaId === top.sagaId, MAX_STACK_COVERS)) : [];
  });

  /** Covers of the most played studio's games (from the cached library). */
  protected readonly studioCovers = computed(() => {
    const top = this.topDeveloper();
    return top ? withArt(topCovers(this.library() ?? [], byDeveloper(top.developer), MAX_STACK_COVERS)) : [];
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

  protected platformName(name: string): string {
    return this.format.platform(name);
  }

  // Teaser visuals: empty when there is nothing to draw (the card keeps the room).

  /** Heat level of the last five weeks, oldest first. */
  protected readonly activityStrip = computed(() => recentDays(this.activity()?.days ?? [], this.today, ACTIVITY_STRIP_DAYS));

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
