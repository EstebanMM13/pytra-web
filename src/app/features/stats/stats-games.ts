import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { STATS_RANKING_LIMIT, StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { DropdownOption } from '../../shared/ui/dropdown';
import { Skeleton } from '../../shared/ui/skeleton';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingColumn, RankingColumnKey, RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { statsSection } from './stats-section';
import { coverMap, joinParts, ratingShare, shares } from './stats.logic';
import { SHORT_GEM_MAX_HOURS, SHORT_GEM_MIN_RATING } from './stats-games.logic';

/** Rows of the ranking before "see all": the page has a single list. */
const RANKING_PREVIEW = 10;

/**
 * The rankings to pick from ("Sort by"), in order; the picked one is in `?by=` (the first one
 * without it). The most played come singleplayer or online.
 */
const GAME_RANKINGS = [
  'mostPlayed',
  'mostPlayedOnline',
  'topRated',
  'mostReplayed',
  'longestRuns',
  'shortGems',
  'mostDaysPlayed',
] as const;
type GameRanking = (typeof GAME_RANKINGS)[number];

const BY_OPTIONS: readonly DropdownOption<GameRanking>[] = GAME_RANKINGS.map((key) => ({
  value: key,
  label: key === 'mostPlayedOnline' ? 'stats.rankings.mostPlayedOnline' : `stats.games.${key}`,
}));

/** The ranking on screen. */
interface Ranking {
  key: GameRanking;
  title: string;
  /** Small line under the title explaining the rule (short gems' thresholds). */
  hint: string | null;
  columns: RankingColumn[];
  /** The column the API ranks by. */
  sort: RankingColumnKey;
  /** What the rows are, for the table's footer. */
  unit: string;
  rows: RankingRow[];
  empty: string;
}

/** A game row's library figures: total hours, rating, runs and the last year played. */
type GameCells = Pick<RankingRow['cells'], 'hours' | 'rating' | 'runs' | 'last'>;

/**
 * Games ranking (`/stats/games?by=`, all time): one table of the library's games, up to 50 rows, by
 * the picked criterion: most played (singleplayer or online), top rated, most replayed, longest
 * single runs, short gems or most diary days. Besides the ranked figure, each row shows the game's
 * library figures (hours, rating, runs, last year played). The dashboard keeps the top 5 of the
 * first ones and links here. Every row opens its game (or its run).
 */
@Component({
  selector: 'app-stats-games',
  imports: [
    Navbar,
    Skeleton,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsRankingTable,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-games.html',
})
export class StatsGames {
  private readonly router = inject(Router);
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly card = STATS_CARD;
  protected readonly preview = RANKING_PREVIEW;
  protected readonly byOptions = BY_OPTIONS;
  protected readonly by = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(
      map((params) => GAME_RANKINGS.find((key) => key === params.get('by')) ?? GAME_RANKINGS[0]),
    ),
    { initialValue: GAME_RANKINGS[0] as GameRanking },
  );

  // All-time data: the year param is ignored.
  protected readonly section = statsSection(() =>
    combineLatest([
      this.stats.getMostPlayedSingleplayer(STATS_RANKING_LIMIT),
      this.stats.getMostPlayedOnline(STATS_RANKING_LIMIT),
      this.stats.getTopRatedGames(STATS_RANKING_LIMIT),
      this.stats.getGameRankings(),
    ]),
  );
  protected readonly state = this.section.state;
  private readonly library = statsLibrary();
  private readonly covers = computed(() => coverMap(this.library() ?? []));
  /** Library games by id, for each row's figures and second line the rankings do not send. */
  private readonly games = computed(
    () => new Map((this.library() ?? []).map((game) => [game.id, game])),
  );

  protected setBy(by: GameRanking): void {
    void this.router.navigate(['/stats/games'], { queryParams: by === GAME_RANKINGS[0] ? {} : { by }, replaceUrl: true });
  }

  private cover(gameId: number, name: string): RankingRow['cover'] {
    return { url: this.covers().get(gameId) ?? null, name };
  }

  /** "Studio · Platform" from the library, null while it loads or when unknown. */
  private detailOf(gameId: number): string | null {
    const game = this.games().get(gameId);
    if (!game) return null;
    const platforms = (game.platformRefs ?? []).slice(0, 2).map((p) => this.format.platform(p.name));
    return joinParts([game.developer?.trim(), ...platforms]) || null;
  }

  /** The game's library figures; a dash for each while the library loads or when unknown. */
  private cellsOf(gameId: number): GameCells {
    const game = this.games().get(gameId);
    const rating = game?.averageRating ?? game?.bestRating ?? null;
    return {
      hours: game?.totalHours ? this.format.hours(game.totalHours) : null,
      rating: rating !== null ? this.format.rating(rating) : null,
      runs: game?.experienceCount ? String(game.experienceCount) : null,
      last: game?.lastPlayedYear ? String(game.lastPlayedYear) : null,
    };
  }

  /** The picked ranking; null until the data loads. */
  protected readonly ranking = computed<Ranking | null>(() => {
    const by = this.by();
    return this.rankings().find((r) => r.key === by) ?? null;
  });

  private readonly rankings = computed<Ranking[]>(() => {
    const data = this.state().data;
    if (!data) return [];
    const [single, online, topRated, rankings] = data;
    const format = this.format;
    const games = format.text('stats.rankings.unit.games');
    const gameColumns = rankingColumns(['hours', 'rating', 'runs', 'last']);
    const mostPlayed = (key: GameRanking, list: typeof single): Ranking => {
      const ratios = shares(list.map((g) => g.totalHours));
      return {
        key,
        title: format.text(BY_OPTIONS.find((o) => o.value === key)!.label),
        hint: null,
        columns: gameColumns,
        sort: 'hours',
        unit: games,
        empty: format.text('common.noData'),
        rows: list.map((g, i) => ({
          key: g.gameId,
          name: g.gameName,
          detail: this.detailOf(g.gameId),
          share: ratios[i],
          cells: { ...this.cellsOf(g.gameId), hours: format.hours(g.totalHours) },
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      };
    };
    const replayRatios = shares(rankings.mostReplayed.map((g) => g.runCount));
    const runRatios = shares(rankings.longestRuns.map((r) => r.hours));
    const dayRatios = shares(rankings.mostDaysPlayed.map((g) => g.days));

    return [
      mostPlayed('mostPlayed', single),
      mostPlayed('mostPlayedOnline', online),
      {
        key: 'topRated',
        title: format.text('stats.games.topRated'),
        hint: null,
        columns: gameColumns,
        sort: 'rating',
        unit: games,
        empty: format.text('stats.games.noRated'),
        // One row per game: the mean of its rated runs and online rating.
        rows: topRated.map((g) => ({
          key: g.gameId,
          name: g.gameName,
          detail: this.detailOf(g.gameId),
          share: ratingShare(g.rating),
          cells: { ...this.cellsOf(g.gameId), hours: format.hours(g.hours), rating: format.rating(g.rating) },
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
      {
        key: 'mostReplayed',
        title: format.text('stats.games.mostReplayed'),
        hint: null,
        columns: rankingColumns(['runs', 'hours', 'rating', 'last']),
        sort: 'runs',
        unit: games,
        empty: format.text('stats.games.noReplays'),
        rows: rankings.mostReplayed.map((g, i) => ({
          key: g.gameId,
          name: g.gameName,
          detail: this.detailOf(g.gameId),
          share: replayRatios[i],
          cells: { ...this.cellsOf(g.gameId), runs: String(g.runCount), hours: format.hours(g.hours) },
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
      {
        key: 'longestRuns',
        title: format.text('stats.games.longestRuns'),
        hint: null,
        columns: rankingColumns(['runHours', 'hours', 'rating', 'last']),
        sort: 'runHours',
        unit: format.text('stats.rankings.unit.runs'),
        empty: format.text('common.noData'),
        rows: rankings.longestRuns.map((r, i) => ({
          key: r.experienceId,
          name: r.gameName,
          detail: joinParts([r.runLabel, this.detailOf(r.gameId)]) || null,
          share: runRatios[i],
          cells: { ...this.cellsOf(r.gameId), runHours: format.hours(r.hours) },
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
        columns: gameColumns,
        sort: 'rating',
        unit: games,
        empty: format.text('stats.games.noGems'),
        rows: rankings.shortGems.map((g) => ({
          key: g.gameId,
          name: g.gameName,
          detail: this.detailOf(g.gameId),
          share: ratingShare(g.rating),
          cells: { ...this.cellsOf(g.gameId), hours: format.hours(g.hours), rating: format.rating(g.rating) },
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
      {
        key: 'mostDaysPlayed',
        title: format.text('stats.games.mostDaysPlayed'),
        hint: null,
        columns: rankingColumns(['days', 'hours', 'rating', 'last']),
        sort: 'days',
        unit: games,
        empty: format.text('stats.games.noDiary'),
        rows: rankings.mostDaysPlayed.map((g, i) => ({
          key: g.gameId,
          name: g.gameName,
          detail: this.detailOf(g.gameId),
          share: dayRatios[i],
          cells: { ...this.cellsOf(g.gameId), days: format.plural('stats.days', g.days) },
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
      },
    ];
  });
}
