import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, startWith, switchMap } from 'rxjs';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import {
  DEVELOPER_MIN_RATED_GAMES,
  DEVELOPER_RANKING_LIMIT,
  STATS_RANKING_LIMIT,
  StatsService,
} from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { Skeleton } from '../../shared/ui/skeleton';
import { todayIso } from '../../shared/utils/run-dates';
import { DIARY_LEVEL_CLASS, DiaryLevel } from '../diary/diary.logic';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { StatsFigure } from './stats-figure';
import { statsFormat } from './stats-format';
import { genreProfiles, genreShareBase } from './stats-genres.logic';
import { heatWeeks, ratingColumns, yearColumns } from './stats-hub.logic';
import { StatsKpi, StatsKpiStrip } from './stats-kpi';
import { statsLibrary } from './stats-library';
import { StatsListRow } from './stats-list-row';
import { StatsPageHeader } from './stats-page-header';
import { STATS_BRAND, STATS_BRAND_DIM } from './stats-palette';
import { sagaProgress } from './stats-sagas.logic';
import { STATS_CARD, STATS_CARD_TITLE, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { decadeParams, finishRate, percentFormat, ratingTemperament, sagaTeaser, topCovers, withArt } from './stats.logic';

/** Weeks of the activity map: 26 on wide screens, the last 18 on phones. */
export const HEAT_WEEKS = 26;
export const HEAT_WEEKS_PHONE = 18;
/** Games under the most played one. */
const TOP_PLAYED = 3;
const LEVELS: readonly DiaryLevel[] = [0, 1, 2, 3, 4];

/**
 * A teaser's data: `undefined` while loading, null when the request failed. Reloaded when a run is
 * saved elsewhere (the "+" menu); the cache serves the previous value meanwhile. Created in an
 * injection context.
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

/**
 * Stats summary (`/stats`), the stats area's first tab, all time (the API's summary endpoints take
 * no year, so it has no period selector): the hours played with a column per year, four
 * indicators, your number ones and how you play. Every block comes from a small cached endpoint
 * fetched in parallel, the same calls the other pages use.
 */
@Component({
  selector: 'app-stats-hub',
  imports: [
    Navbar,
    RouterLink,
    LucideDynamicIcon,
    TranslatePipe,
    GameCover,
    Skeleton,
    StatsBarList,
    StatsFigure,
    StatsKpi,
    StatsKpiStrip,
    StatsListRow,
    StatsPageHeader,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-hub.html',
})
export class StatsHub {
  protected readonly icons = ICONS;
  protected readonly card = STATS_CARD;
  protected readonly cardTitle = STATS_CARD_TITLE;
  protected readonly levelClass = DIARY_LEVEL_CLASS;
  protected readonly levels = LEVELS;
  protected readonly weeks = HEAT_WEEKS;
  protected readonly phoneWeeks = HEAT_WEEKS_PHONE;
  protected readonly heatPhoneFrom = HEAT_WEEKS - HEAT_WEEKS_PHONE;
  private readonly stats = inject(StatsService);
  protected readonly format = statsFormat();

  protected readonly activity = teaser(() => this.stats.getActivity());
  protected readonly byYear = teaser(() => this.stats.getByYear());
  /** All-time totals, like the dashboard: every run (dated or not) plus every online hour. */
  protected readonly summary = teaser(() => this.stats.getSummary());
  private readonly bySaga = teaser(() => this.stats.getBySaga());
  protected readonly platforms = teaser(() => this.stats.getByPlatform());
  // Same parameters as the studios ranking: one shared cache entry.
  private readonly developers = teaser(() => this.stats.getByDeveloper(DEVELOPER_RANKING_LIMIT, DEVELOPER_MIN_RATED_GAMES));
  protected readonly completion = teaser(() => this.stats.getCompletion());
  protected readonly ratings = teaser(() => this.stats.getRatings());
  private readonly byGenre = teaser(() => this.stats.getByGenre());
  private readonly eras = teaser(() => this.stats.getByReleaseEra());
  // The games ranking's lists: one shared cache entry each.
  protected readonly mostPlayed = teaser(() => this.stats.getMostPlayedSingleplayer(STATS_RANKING_LIMIT));
  private readonly topRated = teaser(() => this.stats.getTopRatedGames(STATS_RANKING_LIMIT));
  private readonly today = todayIso();
  protected readonly currentYear = Number(this.today.slice(0, 4));
  private readonly library = statsLibrary();

  // --- Hours played -------------------------------------------------------------------------

  protected readonly yearColumns = computed(() => {
    const years = this.byYear();
    return years === undefined ? undefined : yearColumns(years ?? []);
  });

  /** The year highlighted in the chart: the current one (or the last played), until one is picked. */
  protected readonly selectedYear = linkedSignal(() => {
    const columns = this.yearColumns() ?? [];
    return columns.find((c) => c.year === this.currentYear)?.year ?? columns.at(-1)?.year ?? null;
  });
  protected readonly selectedColumn = computed(() => (this.yearColumns() ?? []).find((c) => c.year === this.selectedYear()) ?? null);
  protected readonly brand = STATS_BRAND;
  protected readonly dim = STATS_BRAND_DIM;

  /** Total hours (runs plus online, as the dashboard), the first year played and the yearly mean. */
  protected readonly hours = computed(() => {
    const summary = this.summary();
    const columns = this.yearColumns();
    if (summary === undefined || columns === undefined) return undefined;
    const total = summary ? summary.totalSingleplayerHours + summary.totalOnlineHours : null;
    const since = columns.length ? columns[0].year : null;
    const mean = total !== null && columns.length ? total / columns.length : null;
    return { total, since, mean };
  });

  /** The small facts under the total: games, finished runs, platforms played (those known). */
  protected readonly facts = computed(() => {
    const summary = this.summary();
    const platforms = this.platforms()?.platforms.filter((p) => p.hours > 0).length ?? null;
    return [
      { key: 'games', label: 'stats.hub.facts.games', value: summary?.totalGames ?? null },
      { key: 'completed', label: 'stats.hub.facts.completed', value: summary?.completedCount ?? null },
      { key: 'platforms', label: 'stats.hub.facts.platforms', value: platforms },
    ].filter((fact) => fact.value !== null && fact.value > 0);
  });

  protected selectYear(year: number): void {
    this.selectedYear.set(year);
  }

  // --- Indicators ---------------------------------------------------------------------------

  protected readonly finish = computed(() => {
    const c = this.completion();
    if (!c) return c;
    const rate = finishRate(c.completedCount, c.abandonedCount, c.triedCount ?? 0);
    return rate === null ? null : { rate, completed: c.completedCount, abandoned: c.abandonedCount };
  });

  protected readonly toFinish = computed(() => {
    const t = this.completion()?.timeToFinish;
    if (!t || t.medianDays === null) return null;
    return { median: Math.round(t.medianDays), mean: t.averageDays === null ? null : Math.round(t.averageDays) };
  });

  protected readonly rating = computed(() => {
    const r = this.ratings();
    if (!r || r.mean === null) return null;
    return { mean: r.mean, count: r.ratedCount, temperament: ratingTemperament(r.mean) };
  });

  protected percent(share: number): string {
    return percentFormat(this.format.locale())(share);
  }

  // --- Number ones --------------------------------------------------------------------------

  /** The most played singleplayer game with its cover, runs and rating (from the library). */
  protected readonly topPlayed = computed(() => {
    const games = this.mostPlayed();
    if (!games) return games;
    const top = games[0];
    if (!top) return null;
    const game = (this.library() ?? []).find((g) => g.id === top.gameId);
    return {
      ...top,
      cover: withArt(topCovers(this.library() ?? [], (g) => g.id === top.gameId, 1))[0] ?? null,
      runs: game?.experienceCount ?? null,
      rating: game?.averageRating ?? null,
    };
  });

  /** The next most played games, as labelled bars scaled to the first. */
  protected readonly playedBars = computed<StatsBar[]>(() => {
    const games = (this.mostPlayed() ?? []).slice(0, TOP_PLAYED);
    const max = games[0]?.totalHours ?? 0;
    return games.map((g) => ({
      key: g.gameId,
      label: g.gameName,
      share: max > 0 ? g.totalHours / max : 0,
      figure: this.format.hours(g.totalHours),
      link: ['/games', g.gameId],
    }));
  });

  protected readonly bestRated = computed(() => {
    const games = this.topRated();
    return games ? (games[0] ?? null) : games;
  });

  protected readonly saga = computed(() => {
    const stats = this.bySaga();
    if (!stats) return stats;
    const top = sagaTeaser(stats).top;
    if (!top) return null;
    const progress = this.library() ? (sagaProgress(this.library()!).find((s) => s.sagaId === top.sagaId) ?? null) : null;
    return { ...top, progress };
  });

  /** The most played genre and its share of all the hours (genres overlap: a share, not a slice). */
  protected readonly genre = computed(() => {
    const genres = this.byGenre();
    if (!genres) return genres;
    // The genres ranking's share base, so the summary and the ranking agree.
    const base = genreShareBase(this.library(), this.byYear() ?? []);
    const top = genreProfiles(genres, [], [], base, formatGenreName)[0];
    if (!top || top.hours <= 0) return null;
    return { ...top, share: base > 0 ? top.share : null };
  });

  protected readonly platform = computed(() => {
    const stats = this.platforms();
    if (!stats) return stats;
    const played = stats.platforms.filter((p) => p.hours > 0);
    const total = played.reduce((sum, p) => sum + p.hours, 0);
    const top = played[0];
    return top ? { ...top, name: this.format.platform(top.name), share: total > 0 ? top.hours / total : 0 } : null;
  });

  protected readonly studio = computed(() => {
    const stats = this.developers();
    return stats ? (stats.topByHours[0] ?? null) : stats;
  });

  /** The release decade played most. */
  protected readonly era = computed(() => {
    const stats = this.eras();
    if (!stats) return stats;
    const top = [...stats.byDecade].filter((d) => d.hours > 0).sort((a, b) => b.hours - a.hours)[0];
    return top ? { ...top, label: this.format.text('stats.decadeLabel', decadeParams(top.decade)) } : null;
  });

  // --- How you play -------------------------------------------------------------------------

  protected readonly heat = computed(() => {
    const activity = this.activity();
    if (!activity) return activity;
    const weeks = heatWeeks(activity.days, this.today, HEAT_WEEKS);
    const phone = heatWeeks(activity.days, this.today, HEAT_WEEKS_PHONE);
    return { ...weeks, phoneStart: phone.start, phoneActiveDays: phone.activeDays };
  });

  protected readonly ratingColumns = computed(() => ratingColumns(this.ratings()?.histogram ?? []));

  /** Short date of the activity map's first day ("9 jun"). */
  protected shortDate(iso: string): string {
    return new Intl.DateTimeFormat(this.format.locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(`${iso}T00:00:00Z`))
      .replace('.', '');
  }
}
