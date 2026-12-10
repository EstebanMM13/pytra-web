import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { combineLatest, map } from 'rxjs';
import { STATS_RANKING_LIMIT, StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { Dropdown, DropdownOption } from '../../shared/ui/dropdown';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { StatsRankingNav } from './stats-ranking-nav';
import { StatsTabs } from './stats-tabs';
import { statsSection } from './stats-section';
import { coverMap, ratingShare, shares } from './stats.logic';
import { SHORT_GEM_MAX_HOURS, SHORT_GEM_MIN_RATING } from './stats-games.logic';

type PlayMode = 'single' | 'online';

/**
 * Every row keeps its small line, a blank one when there is nothing to say, so all the rows (and
 * the cards side by side) have the same height.
 */
function subLine(text: string | null | undefined): string {
  return text || ' ';
}

const PLAY_MODE_OPTIONS: readonly SegmentedOption<PlayMode>[] = [
  { value: 'single', label: 'stats.games.single' },
  { value: 'online', label: 'stats.games.online' },
];

/** Rows of the ranking before "show all": the page has a single list. */
const RANKING_PREVIEW = 10;

/** The rankings to pick from, in order; the picked one is in `?by=` (the first one without it). */
const GAME_RANKINGS = ['mostPlayed', 'topRated', 'mostReplayed', 'longestRuns', 'shortGems', 'mostDaysPlayed'] as const;
type GameRanking = (typeof GAME_RANKINGS)[number];

const BY_OPTIONS: readonly DropdownOption<GameRanking>[] = GAME_RANKINGS.map((key) => ({
  value: key,
  label: `stats.games.${key}`,
}));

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
    Dropdown,
    Navbar,
    RouterLink,
    TranslatePipe,
    SectionHeader,
    Segmented,
    Skeleton,
    StatsBarList,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-games.html',
})
export class StatsGames {
  private readonly router = inject(Router);
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly preview = RANKING_PREVIEW;
  protected readonly options = GAME_RANKINGS;
  protected readonly byOptions = BY_OPTIONS;
  protected readonly by = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(
      map((params) => GAME_RANKINGS.find((key) => key === params.get('by')) ?? GAME_RANKINGS[0]),
    ),
    { initialValue: GAME_RANKINGS[0] as GameRanking },
  );
  protected readonly playModeOptions = PLAY_MODE_OPTIONS;
  protected readonly playMode = signal<PlayMode>('single');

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
  /** Library games by id, for each row's small line (runs, hours) the rankings do not send. */
  private readonly games = computed(
    () => new Map((this.library() ?? []).map((game) => [game.id, game])),
  );

  protected setBy(by: GameRanking): void {
    void this.router.navigate(['/stats/games'], { queryParams: by === GAME_RANKINGS[0] ? {} : { by }, replaceUrl: true });
  }

  private cover(gameId: number, name: string): StatsBar['cover'] {
    return { url: this.covers().get(gameId) ?? null, name };
  }

  /** Most played games of the picked mode, by hours. */
  private readonly mostPlayedRows = computed<StatsBar[]>(() => {
    const data = this.state().data;
    if (!data) return [];
    const games = this.playMode() === 'single' ? data[0] : data[1];
    const ratios = shares(games.map((g) => g.totalHours));
    return games.map((g, i) => ({
      key: g.gameId,
      label: g.gameName,
      share: ratios[i],
      figure: this.format.hours(g.totalHours),
      sub: subLine(
        this.playMode() === 'online'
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

  /** The picked ranking; null until the data loads. */
  protected readonly ranking = computed<Ranking | null>(() => {
    const by = this.by();
    return this.rankings().find((r) => r.key === by) ?? null;
  });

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
        // One row per game: the mean of its rated runs and online rating.
        rows: topRated.map((g) => ({
          key: g.gameId,
          label: g.gameName,
          share: ratingShare(g.rating),
          figure: format.rating(g.rating),
          figureClass: ratingTone(g.rating),
          sub: subLine(g.ratedCount > 1 ? format.text('stats.games.ratedRuns', { count: g.ratedCount }) : null),
          link: ['/games', g.gameId],
          cover: this.cover(g.gameId, g.gameName),
        })),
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
