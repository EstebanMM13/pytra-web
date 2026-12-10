import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon, LucideIconInput } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { FinishedRun } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { GameCover, sizedCoverUrl } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { StatsColumn, StatsColumnChart } from './stats-column-chart';
import { StatsDonut } from './stats-donut';
import { statsFormat } from './stats-format';
import { StatsHero } from './stats-hero';
import { statsLibrary } from './stats-library';
import { STATS_BRAND, STATS_BRAND_MUTED, STATS_TRIED } from './stats-palette';
import { StatsPill } from './stats-pill';
import { StatsLoadError } from './stats-load-error';
import { statsSection } from './stats-section';
import { bucketRange } from '../games/play-filters.logic';
import {
  GAMES_LINK,
  MIN_ABANDONMENT_SAMPLE,
  abandonmentRanking,
  coverMap,
  finishRate,
  gamesLinkParams,
  joinParts,
  percentFormat,
  ratingShare,
} from './stats.logic';

/** A count beside the finish ring: a dot in its slice colour, or an icon when it is no slice. */
interface HabitCountRow {
  key: string;
  label: string;
  value: number | string;
  color: string | null;
  icon?: LucideIconInput;
  iconClass?: string;
}

/**
 * Habits block (the style tab for all time, a year's detail for `year`): a ring of the finish rate (completed vs abandoned vs tried) with
 * the counts, days to finish (median, extremes, a histogram of the buckets), abandonment rate per
 * genre (genres with tiny samples hidden) and run length vs rating. Bucket columns and genre rows
 * open the library on the games behind them (in the year scope too).
 */
@Component({
  selector: 'app-stats-habits',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    TranslatePipe,
    TranslatePluralPipe,
    SectionHeader,
    Skeleton,
    StatsBarList,
    StatsColumnChart,
    StatsDonut,
    StatsHero,
    GameCover,
    StatsPill,
    StatsLoadError,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-habits.html',
  host: { class: 'flex flex-col gap-4 md:gap-6' },
})
export class StatsHabits {
  protected readonly icons = ICONS;
  protected readonly minSample = MIN_ABANDONMENT_SAMPLE;
  /** As many rows as the length buckets beside it. */
  protected readonly preview = 4;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  /** The year on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly section = statsSection((year) => this.stats.getCompletion(year), this.year);
  protected readonly state = this.section.state;
  private readonly library = statsLibrary();
  /** Covers of the fastest / slowest runs' games, from the cached library (the API sends none). */
  private readonly covers = computed(() => coverMap(this.library() ?? []));

  protected coverOf(gameId: number): string | null {
    return this.covers().get(gameId) ?? null;
  }

  /** The small cover variant for a blurred backdrop (no detail survives the blur). */
  protected backdropOf(gameId: number): string | null {
    return sizedCoverUrl(this.coverOf(gameId), 'small');
  }

  /** A backdrop that fails to load is hidden: the card keeps its glass look. */
  protected hideBroken(event: Event): void {
    (event.target as HTMLElement).hidden = true;
  }

  protected readonly roundDays = (days: number | null | undefined): number => Math.round(days ?? 0);

  /** Completed, abandoned and tried runs as ring slices (an empty ring before any of them). */
  protected readonly finishSlices = computed(() => {
    const c = this.state().data;
    const tried = c?.triedCount ?? 0;
    const total = c ? c.completedCount + c.abandonedCount + tried : 0;
    if (!c || total === 0) return [];
    return [
      { key: 'completed', color: STATS_BRAND, share: c.completedCount / total },
      { key: 'abandoned', color: STATS_BRAND_MUTED, share: c.abandonedCount / total },
      ...(tried > 0 ? [{ key: 'tried', color: STATS_TRIED, share: tried / total }] : []),
    ];
  });

  /**
   * The counts beside the ring (completed, abandoned and tried with the ring's colours), then with an icon
   * the mean hours a game gets before being left as tried (when any was) and the replays.
   */
  protected readonly countRows = computed<HabitCountRow[]>(() => {
    const c = this.state().data;
    if (!c) return [];
    const triedHours = c.triedAverageHours ?? null;
    return [
      { key: 'completed', label: 'stats.habits.completed', value: c.completedCount, color: STATS_BRAND },
      { key: 'abandoned', label: 'stats.habits.abandoned', value: c.abandonedCount, color: STATS_BRAND_MUTED },
      { key: 'tried', label: 'stats.habits.tried', value: c.triedCount ?? 0, color: STATS_TRIED },
      ...(triedHours !== null
        ? [{ key: 'triedHours', label: 'stats.habits.triedHours', value: this.format.hours(triedHours), color: null, icon: ICONS.circleEye, iconClass: 'text-tried' }]
        : []),
      { key: 'replays', label: 'stats.habits.replays', value: c.replayCount, color: null, icon: ICONS.repeat, iconClass: 'text-muted' },
    ];
  });

  /** The rows with a ring colour, then the others. */
  protected readonly countGroups = computed(() => {
    const rows = this.countRows();
    return [rows.filter((row) => row.color), rows.filter((row) => !row.color)];
  });

  /** How long a run took: its days or, started and finished the same day, its hours when known. */
  protected runDuration(run: FinishedRun): string {
    if (run.days > 0) return this.format.plural('stats.days', run.days);
    const hours = run.hours ?? 0;
    // More hours than a day has: the dates or the hours are wrong.
    return hours > 0 && hours <= 24 ? this.format.hours(hours) : this.format.text('stats.habits.underOneDay');
  }

  /** The finish rate as a percentage, null before any completed or abandoned run. */
  protected readonly finishPercent = computed(() => {
    const c = this.state().data;
    const rate = c ? finishRate(c.completedCount, c.abandonedCount, c.triedCount ?? 0) : null;
    return rate === null ? null : percentFormat(this.format.locale())(rate);
  });

  /** Days-to-finish buckets as histogram columns; non-empty ones open the library on their runs. */
  protected readonly dayColumns = computed<StatsColumn[]>(() => {
    const buckets = this.state().data?.timeToFinish.buckets ?? [];
    const year = this.state().year;
    const f = this.format;
    return buckets.map((b) => ({
      key: b.label,
      label: b.label,
      value: b.count,
      figure: String(b.count),
      title: joinParts([
        `${f.text('stats.habits.daysRange', { label: b.label })}: ${f.plural('stats.runs', b.count)}`,
        // The library lists games: say how many when it differs from the runs.
        b.gameCount !== undefined && b.gameCount !== b.count ? f.plural('common.games', b.gameCount) : null,
      ]),
      link: b.count > 0 ? GAMES_LINK : null,
      queryParams: gamesLinkParams({ days: bucketRange(b.minDays, b.maxDays), year }),
    }));
  });

  protected readonly abandonment = computed(() => abandonmentRanking(this.state().data?.abandonmentByGenre ?? []));

  protected readonly abandonmentRows = computed<StatsBar[]>(() => {
    const percent = new Intl.NumberFormat(this.format.locale(), { style: 'percent', maximumFractionDigits: 0 });
    const year = this.state().year;
    return this.abandonment().shown.map((g) => ({
      link: GAMES_LINK,
      queryParams: gamesLinkParams({ genre: g.genreId, year }),
      key: g.genreId,
      label: formatGenreName(g.genreName),
      share: g.abandonmentRate,
      figure: percent.format(g.abandonmentRate),
      sub: this.format.text('stats.habits.abandonmentRow', {
        abandoned: g.abandonedCount,
        total: g.completedCount + g.abandonedCount,
      }),
    }));
  });

  protected readonly hoursRows = computed<StatsBar[]>(() => {
    const f = this.format;
    const year = this.state().year;
    return (this.state().data?.hoursBuckets ?? []).map((b) => ({
      key: b.label,
      label: f.text('stats.habits.hoursRange', { label: b.label }),
      share: ratingShare(b.averageRating),
      figure: b.averageRating !== null ? f.rating(b.averageRating) : f.text('stats.habits.noRating'),
      figureClass: b.averageRating !== null ? ratingTone(b.averageRating) : 'text-faint',
      sub: joinParts([
        f.text('stats.habits.hoursRow', {
          runs: f.plural('stats.runs', b.runCount),
          rated: f.plural('stats.studios.rated', b.ratedCount),
        }),
        b.gameCount !== undefined && b.gameCount !== b.runCount ? f.plural('common.games', b.gameCount) : null,
      ]),
      link: b.runCount > 0 ? GAMES_LINK : null,
      queryParams: gamesLinkParams({ hours: bucketRange(b.minHours, b.maxHours), year }),
    }));
  });
}
