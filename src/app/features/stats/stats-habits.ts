import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FinishedRun } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { StatsFigure } from './stats-figure';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsListRow } from './stats-list-row';
import { STATS_ABANDONED, STATS_BRAND, STATS_BRAND_DIM, STATS_TRIED } from './stats-palette';
import { StatsLoadError } from './stats-load-error';
import { STATS_CARD, STATS_CARD_TITLE } from './stats-section-head';
import { statsSection } from './stats-section';
import { lengthRatingTrend, medianBucketIndex } from './stats-style.logic';
import { bucketRange } from '../games/play-filters.logic';
import {
  GAMES_LINK,
  MIN_ABANDONMENT_SAMPLE,
  abandonmentRanking,
  columnHeights,
  coverMap,
  gamesLinkParams,
  joinParts,
  percentFormat,
  ratingShare,
} from './stats.logic';

/** One way a run ends: a slice of the stacked bar and its legend entry. */
interface OutcomePart {
  key: 'completed' | 'abandoned' | 'tried';
  label: string;
  count: number;
  color: string;
  /** Share of the closed runs (0..1). */
  share: number;
  /** The share as a percentage, a dash before any closed run. */
  percent: string;
}

/** Plain-language conclusion of the length vs rating card (listed in full so the keys stay greppable). */
const TREND_KEYS = {
  longer: 'stats.habits.trend.longer',
  shorter: 'stats.habits.trend.shorter',
} as const;

/**
 * Habits block (the style tab, a year's detail for `year`): how runs end (one stacked bar of
 * completed / abandoned / tried with a legend, replays and the mean hours before leaving a game
 * beside it), days to finish (bucket columns, the median's highlighted) beside the fastest and
 * slowest runs, then abandonment rate per genre (genres with tiny samples hidden) beside run length
 * vs rating. Bucket columns and rows open the library on the games behind them (in the year scope too).
 */
@Component({
  selector: 'app-stats-habits',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    TranslatePluralPipe,
    Skeleton,
    StatsBarList,
    StatsFigure,
    StatsListRow,
    StatsLoadError,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-habits.html',
  host: { class: 'flex flex-col gap-4 md:gap-6' },
})
export class StatsHabits {
  protected readonly card = STATS_CARD;
  protected readonly cardTitle = STATS_CARD_TITLE;
  protected readonly minSample = MIN_ABANDONMENT_SAMPLE;
  /** As many rows as the length buckets beside it. */
  protected readonly preview = 4;
  private readonly stats = inject(StatsService);
  protected readonly format = statsFormat();
  /** The year on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly section = statsSection((year) => this.stats.getCompletion(year), this.year);
  protected readonly state = this.section.state;
  private readonly library = statsLibrary();
  /** Covers of the fastest / slowest runs' games, from the cached library (the API sends none). */
  private readonly covers = computed(() => coverMap(this.library() ?? []));

  protected coverOf(run: FinishedRun): { url: string | null; name: string } {
    return { url: this.covers().get(run.gameId) ?? null, name: run.gameName };
  }

  protected readonly roundDays = (days: number | null | undefined): number => Math.round(days ?? 0);

  /** Completed, abandoned and tried runs: the stacked bar's slices and its legend. */
  protected readonly outcome = computed(() => {
    const c = this.state().data;
    if (!c) return null;
    const f = this.format;
    const percent = percentFormat(f.locale());
    const counts = [
      { key: 'completed' as const, label: 'stats.habits.completed', count: c.completedCount, color: STATS_BRAND },
      { key: 'abandoned' as const, label: 'stats.habits.abandoned', count: c.abandonedCount, color: STATS_ABANDONED },
      { key: 'tried' as const, label: 'stats.habits.tried', count: c.triedCount ?? 0, color: STATS_TRIED },
    ];
    const total = counts.reduce((sum, part) => sum + part.count, 0);
    const parts: OutcomePart[] = counts.map((part) => ({
      ...part,
      share: total > 0 ? part.count / total : 0,
      percent: total > 0 ? percent(part.count / total) : '—',
    }));
    const aria = parts.map((part) => `${f.text(part.label)}: ${part.count} (${part.percent})`).join(', ');
    return { total, parts, aria };
  });

  /** The figures beside the bar: the mean hours before leaving a game as tried (when any was), then the replays. */
  protected readonly sideCounts = computed(() => {
    const c = this.state().data;
    if (!c) return [];
    const triedHours = c.triedAverageHours ?? null;
    return [
      ...(triedHours !== null ? [{ key: 'triedHours', label: 'stats.habits.triedHours', value: this.format.hours(triedHours) }] : []),
      { key: 'replays', label: 'stats.habits.replays', value: String(c.replayCount) },
    ];
  });

  /** How long a run took: its days or, started and finished the same day, its hours when known. */
  protected runDuration(run: FinishedRun): string {
    if (run.days > 0) return this.format.plural('stats.days', run.days);
    const hours = run.hours ?? 0;
    // More hours than a day has: the dates or the hours are wrong.
    return hours > 0 && hours <= 24 ? this.format.hours(hours) : this.format.text('stats.habits.underOneDay');
  }

  /** The fastest and slowest runs, the ones there are. */
  protected readonly extremes = computed(() => {
    const t = this.state().data?.timeToFinish;
    if (!t) return [];
    return [
      { key: 'fastest', label: 'stats.habits.fastest', run: t.fastest },
      { key: 'slowest', label: 'stats.habits.slowest', run: t.slowest },
    ].filter((entry): entry is { key: string; label: string; run: FinishedRun } => entry.run !== null);
  });

  /**
   * Days-to-finish buckets as columns with their count on top, the one holding the median
   * highlighted (the others dimmed); non-empty ones open the library on their runs.
   */
  protected readonly dayColumns = computed(() => {
    const t = this.state().data?.timeToFinish;
    const buckets = t?.buckets ?? [];
    const year = this.state().year;
    const f = this.format;
    const heights = columnHeights(buckets.map((b) => b.count));
    const median = medianBucketIndex(buckets, t?.medianDays);
    return buckets.map((b, i) => ({
      key: b.label,
      label: b.label,
      count: b.count,
      height: heights[i],
      median: i === median,
      color: i === median ? STATS_BRAND : STATS_BRAND_DIM,
      title: joinParts([
        `${f.text('stats.habits.daysRange', { label: b.label })}: ${f.plural('stats.runs', b.count)}`,
        // The library lists games: say how many when it differs from the runs.
        b.gameCount !== undefined && b.gameCount !== b.count ? f.plural('common.games', b.gameCount) : null,
        i === median ? f.text('stats.habits.medianBucket') : null,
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
      figureClass: b.averageRating !== null ? ratingTone(b.averageRating) : 'text-muted',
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

  /** The length vs rating conclusion's key, null when the trend is not clear. */
  protected readonly trendKey = computed(() => {
    const trend = lengthRatingTrend(this.state().data?.hoursBuckets ?? []);
    return trend ? TREND_KEYS[trend] : null;
  });
}
