import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { combineLatest, map, of } from 'rxjs';
import { TopRatedGame } from '../../core/models/stats.model';
import { STATS_RANKING_LIMIT, StatsService } from '../../core/services/stats.service';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';
import { StatsYearRuns } from './stats-year-runs';
import { statsSection } from './stats-section';
import { coverMap, ratingShare, shares } from './stats.logic';
import { SHORT_GEM_MAX_HOURS, SHORT_GEM_MIN_RATING } from './stats-games.logic';
import { mergePlayModes } from '../../shared/utils/play-modes';

type PlayMode = 'all' | 'single' | 'online';

/**
 * Every row keeps its small line, a blank one when there is nothing to say, so all the rows (and
 * the cards side by side) have the same height.
 */
function subLine(text: string | null | undefined): string {
  return text || ' ';
}

/** All mixes single player, hybrid and online hours (each game once); it comes first. */
const PLAY_MODE_OPTIONS: readonly SegmentedOption<PlayMode>[] = [
  { value: 'all', label: 'stats.games.all' },
  { value: 'single', label: 'stats.games.single' },
  { value: 'online', label: 'stats.games.online' },
];

/** Rows of the ranking before "show all": the page has a single list. */
const RANKING_PREVIEW = 10;

/** The rankings to pick from, in order; the picked one is in `?by=` (the first one without it). */
const GAME_RANKINGS = ['mostPlayed', 'topRated', 'mostReplayed', 'longestRuns', 'shortGems', 'mostDaysPlayed'] as const;
type GameRanking = (typeof GAME_RANKINGS)[number];
/** The year's runs, the first section with a year picked (no `?by=`, or `?by=runs`); none without a year. */
const YEAR_RUNS = 'runs';
type GamesView = GameRanking | typeof YEAR_RUNS;
/** Rankings that read the picked year's summary; the others come from the year's game rankings. */
const SUMMARY_RANKINGS: ReadonlySet<GameRanking> = new Set<GameRanking>(['mostPlayed', 'topRated']);

/** The ranking on screen. */
interface Ranking {
  key: GameRanking;
  title: string;
  /** Small line under the title explaining the rule (short gems' thresholds). */
  hint: string | null;
  tone: 'brand' | 'gold';
  rows: StatsBar[];
  empty: string;
}

/**
 * Games ranking (`/stats/games?by=`, all time): one list of the library's games, up to 50 rows, by
 * the picked criterion: most played (singleplayer or online), top rated, most replayed, longest
 * single runs, short gems or most diary days. The dashboard keeps the top 5 of the first two and
 * links here. Every row opens its game (or its run).
 */
@Component({
  selector: 'app-stats-games',
  imports: [
    TranslatePipe,
    SectionHeader,
    Segmented,
    Skeleton,
    StatsBarList,
    StatsLoadError,
    StatsLayout,
    StatsSubnav,
    StatsYearRuns,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-games.html',
})
export class StatsGames {
  protected readonly period = statsPeriod();
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly preview = RANKING_PREVIEW;
  private readonly requestedBy = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('by'))), {
    initialValue: null,
  });
  /** The sections of the period, in order: a year's runs first, then the rankings. */
  private readonly views = computed<GamesView[]>(() =>
    this.period.year() === null ? [...GAME_RANKINGS] : [YEAR_RUNS, ...GAME_RANKINGS],
  );
  /** The section on screen: the one in `?by=`, else the period's first (an unknown one too). */
  protected readonly by = computed<GamesView>(() => {
    const by = this.requestedBy();
    return this.views().find((view) => view === by) ?? this.views()[0];
  });
  protected readonly playModeOptions = PLAY_MODE_OPTIONS;
  protected readonly playMode = signal<PlayMode>('all');

  // Most played and top rated are all time here; with a year they come from the year summary below.
  protected readonly section = statsSection(
    (year) =>
      combineLatest([
        this.stats.getMostPlayedSingleplayer(STATS_RANKING_LIMIT),
        this.stats.getMostPlayedOnline(STATS_RANKING_LIMIT),
        this.stats.getTopRatedGames(STATS_RANKING_LIMIT),
        this.stats.getGameRankings(year),
      ]),
    this.period.year,
  );
  protected readonly state = this.section.state;
  /** The picked year's summary (its most played, top rated and online games); null for all time. */
  private readonly yearSummary = statsSection(
    (year) => (year === null ? of(null) : this.stats.getYearSummary(year)),
    this.period.year,
  ).state;
  private readonly library = statsLibrary();
  private readonly covers = computed(() => coverMap(this.library() ?? []));
  /** Library games by id, for each row's small line (runs, hours) the rankings do not send. */
  private readonly games = computed(
    () => new Map((this.library() ?? []).map((game) => [game.id, game])),
  );

  /** The sections (N3), the first one without `?by=`; each keeps the period. */
  protected readonly items = computed<StatsSubnavItem[]>(() => {
    return this.views().map((key, i) => ({
      key,
      label: `stats.games.${key}`,
      link: '/stats/games',
      queryParams: this.period.params(i === 0 ? {} : { by: key }),
    }));
  });

  private cover(gameId: number, name: string): StatsBar['cover'] {
    return { url: this.covers().get(gameId) ?? null, name };
  }

  /** Most played games of the picked mode, by hours (of the picked year's runs and online diary hours). */
  private readonly mostPlayedRows = computed<StatsBar[]>(() => {
    const data = this.state().data;
    if (!data) return [];
    const year = this.yearSummary().data;
    const single = year !== null ? year.mostPlayed : data[0];
    const online =
      year !== null ? (year.onlineGames ?? []).map((g) => ({ gameId: g.gameId, gameName: g.gameName, totalHours: g.hours })) : data[1];
    const mode = this.playMode();
    const games = mode === 'single' ? single : mode === 'online' ? online : mergePlayModes(single, online);
    const onlineIds = new Set(online.map((g) => g.gameId));
    const ratios = shares(games.map((g) => g.totalHours));
    return games.map((g, i) => ({
      key: g.gameId,
      label: g.gameName,
      share: ratios[i],
      figure: this.format.hours(g.totalHours),
      sub: subLine(
        mode === 'online' || (mode === 'all' && !this.runsOf(g.gameId) && onlineIds.has(g.gameId))
          ? this.format.text('stats.games.online')
          : this.runsOf(g.gameId),
      ),
      link: ['/games', g.gameId],
      cover: this.cover(g.gameId, g.gameName),
    }));
  });

  /** "3 runs" from the library, null while it loads or when unknown. */
  private runsOf(gameId: number): string | null {
    const count = this.games().get(gameId)?.experienceCount;
    return count ? this.format.plural('stats.runs', count) : null;
  }

  /** The game's total hours from the library, null while it loads or when unknown. */
  private hoursOf(gameId: number): string | null {
    const hours = this.games().get(gameId)?.totalHours;
    return hours ? this.format.hours(hours) : null;
  }

  /** The picked ranking; null until the data loads (and the picked year's summary, when it needs it). */
  protected readonly ranking = computed<Ranking | null>(() => {
    const by = this.by();
    if (by === YEAR_RUNS) return null;
    if (this.period.year() !== null && SUMMARY_RANKINGS.has(by) && !this.yearSummary().data) return null;
    return this.rankings().find((r) => r.key === by) ?? null;
  });

  /** Best rated games: all time from the ranking, or the picked year's from its summary. */
  private topRatedRows(allTime: readonly TopRatedGame[]): StatsBar[] {
    const format = this.format;
    const year = this.yearSummary().data;
    const games = year
      ? year.topRated.map((g) => ({ gameId: g.gameId, gameName: g.gameName, rating: g.avgRating, ratedCount: g.experienceCount }))
      : allTime;
    return games.map((g) => ({
      key: g.gameId,
      label: g.gameName,
      share: ratingShare(g.rating),
      figure: format.rating(g.rating),
      figureClass: ratingTone(g.rating),
      sub: subLine(g.ratedCount > 1 ? format.text('stats.games.ratedRuns', { count: g.ratedCount }) : null),
      link: ['/games', g.gameId],
      cover: this.cover(g.gameId, g.gameName),
    }));
  }

  private readonly rankings = computed<Ranking[]>(() => {
    const data = this.state().data;
    if (!data) return [];
    const [, , topRated, rankings] = data;
    const format = this.format;
    const replayRatios = shares(rankings.mostReplayed.map((g) => g.runCount));
    const runRatios = shares(rankings.longestRuns.map((r) => r.hours));
    const dayRatios = shares(rankings.mostDaysPlayed.map((g) => g.days));

    return [
      {
        key: 'mostPlayed',
        title: format.text('stats.games.mostPlayed'),
        hint: null,
        tone: 'brand',
        empty: format.text('common.noData'),
        rows: this.mostPlayedRows(),
      },
      {
        key: 'topRated',
        title: format.text('stats.games.topRated'),
        hint: null,
        tone: 'gold',
        empty: format.text('stats.games.noRated'),
        // One row per game: the mean of its rated runs and online rating (the year's rated runs, with a year).
        rows: this.topRatedRows(topRated),
      },
      {
        key: 'mostReplayed',
        title: format.text('stats.games.mostReplayed'),
        hint: null,
        tone: 'brand',
        empty: format.text('stats.games.noReplays'),
        rows: rankings.mostReplayed.map((g, i) => ({
          key: g.gameId,
          label: g.gameName,
          share: replayRatios[i],
          figure: format.plural('stats.runs', g.runCount),
          sub: format.hours(g.hours),
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
      {
        key: 'longestRuns',
        title: format.text('stats.games.longestRuns'),
        hint: null,
        tone: 'brand',
        empty: format.text('common.noData'),
        rows: rankings.longestRuns.map((r, i) => ({
          key: r.experienceId,
          label: r.gameName,
          share: runRatios[i],
          figure: format.hours(r.hours),
          sub: subLine(r.runLabel),
          link: ['/games', r.gameId, 'experiences', r.experienceId],
          cover: this.cover(r.gameId, r.gameName),
        })),
      },
      {
        key: 'shortGems',
        title: format.text('stats.games.shortGems'),
        hint: format.text('stats.games.shortGemsHint', {
          rating: format.point(SHORT_GEM_MIN_RATING),
          hours: format.hours(SHORT_GEM_MAX_HOURS),
        }),
        tone: 'gold',
        empty: format.text('stats.games.noGems'),
        rows: rankings.shortGems.map((g) => ({
          key: g.gameId,
          label: g.gameName,
          share: ratingShare(g.rating),
          figure: format.rating(g.rating),
          figureClass: ratingTone(g.rating),
          sub: format.hours(g.hours),
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
      {
        key: 'mostDaysPlayed',
        title: format.text('stats.games.mostDaysPlayed'),
        hint: null,
        tone: 'brand',
        empty: format.text('stats.games.noDiary'),
        rows: rankings.mostDaysPlayed.map((g, i) => ({
          key: g.gameId,
          label: g.gameName,
          share: dayRatios[i],
          figure: format.plural('stats.days', g.days),
          sub: subLine(this.hoursOf(g.gameId)),
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
    ];
  });
}
