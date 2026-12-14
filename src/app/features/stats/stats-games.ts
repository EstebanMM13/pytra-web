import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { combineLatest, map } from 'rxjs';
import { STATS_RANKING_LIMIT, StatsService } from '../../core/services/stats.service';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { ICONS } from '../../shared/ui/icons';
import { StatsLayout } from './stats-layout';
import { statsPeriod } from './stats-period';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';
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
    LucideDynamicIcon,
    TranslatePipe,
    SectionHeader,
    Segmented,
    Skeleton,
    StatsBarList,
    StatsLoadError,
    StatsLayout,
    StatsSubnav,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-games.html',
})
export class StatsGames {
  protected readonly icons = ICONS;
  protected readonly period = statsPeriod();
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly preview = RANKING_PREVIEW;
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

  /** The rankings as sections (N3), the first one without `?by=`; each keeps the period. */
  protected readonly items = computed<StatsSubnavItem[]>(() =>
    GAME_RANKINGS.map((key, i) => ({
      key,
      label: `stats.games.${key}`,
      link: '/stats/games',
      queryParams: this.period.params(i === 0 ? {} : { by: key }),
    })),
  );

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
