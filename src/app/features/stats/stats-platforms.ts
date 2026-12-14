import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { ICONS } from '../../shared/ui/icons';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW, StatsBar, StatsBarList } from './stats-bar-list';
import { StatsDonut } from './stats-donut';
import { statsFormat } from './stats-format';
import { StatsHero } from './stats-hero';
import { StatsLoadError } from './stats-load-error';
import { RANKING_OPTIONS, RankingMode } from './stats-ranking';
import { platformBars } from './stats-platform-bars';
import { statsPlatformColors } from './stats-platform-colors';
import { statsSection } from './stats-section';
import {
  REST_SLICE_COLOR,
  percentFormat,
  shareSlices,
  stackLegend,
  yearSegments,
} from './stats.logic';

/** Platforms of the share ring before the rest is grouped into one "others" slice. */
const SHARE_SLICES = 5;

/**
 * Platforms ranking (`/stats/collection/platforms`, all time unless a year is given): a ring of the share of hours per platform (the
 * top one in its hole), then the platforms ranked by hours or by rating (each row opens the library
 * on that platform), and every year's hours stacked by platform (each year links to its summary). Platforms of one family get
 * distinct shades of its colour.
 */
@Component({
  selector: 'app-stats-platforms',
  imports: [
    RouterLink,
    TranslatePipe,
    HoursPipe,
    SectionHeader,
    Skeleton,
    StatsBarList,
    StatsDonut,
    StatsHero,
    StatsLoadError,
    Segmented,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4 md:gap-6' },
  templateUrl: './stats-platforms.html',
})
export class StatsPlatforms {
  protected readonly icons = ICONS;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  /** The period on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly section = statsSection((year) => this.stats.getByPlatform(year), this.year);
  protected readonly state = this.section.state;
  private readonly colorOf = statsPlatformColors();
  protected readonly preview = STATS_LIST_PREVIEW;

  protected readonly rankingOptions = RANKING_OPTIONS;
  protected readonly ranking = signal<RankingMode>('hours');

  protected readonly rows = computed<StatsBar[]>(() =>
    platformBars(this.state().data?.platforms ?? [], { format: this.format, colorOf: this.colorOf(), mode: this.ranking(), year: this.state().year }),
  );

  /** Share of hours per platform (the biggest ones, the rest grouped), null without hours. */
  protected readonly share = computed(() => {
    const platforms = this.state().data?.platforms ?? [];
    const colorOf = this.colorOf();
    const slices = shareSlices(
      platforms.map((p) => ({ key: p.platformId, name: this.format.platform(p.name), value: p.hours, color: colorOf(p.platformId, p.color) })),
      SHARE_SLICES,
      { name: this.format.text('stats.platforms.others'), color: REST_SLICE_COLOR },
    );
    if (!slices.length) return null;
    const percent = percentFormat(this.format.locale());
    return {
      total: slices.reduce((sum, slice) => sum + slice.value, 0),
      slices: slices.map((slice) => ({ ...slice, percent: percent(slice.share) })),
    };
  });

  /** Years newest first, each a stacked bar scaled to the busiest year. */
  protected readonly years = computed(() => {
    const byYear = this.state().data?.byYear ?? [];
    const max = Math.max(0, ...byYear.map((y) => y.totalHours));
    const unassigned = this.format.text('stats.platforms.unassigned');
    const colorOf = this.colorOf();
    return [...byYear]
      .filter((y) => y.totalHours > 0)
      .reverse()
      .map((y) => ({
        year: y.year,
        totalHours: y.totalHours,
        segments: yearSegments(y, max, unassigned, colorOf).map((s) => ({
          ...s,
          name: typeof s.key === 'number' ? this.format.platform(s.name) : s.name,
        })),
      }));
  });

  protected readonly legend = computed(() =>
    stackLegend(this.state().data?.byYear ?? [], this.colorOf()).map((p) => ({ ...p, name: this.format.platform(p.name) })),
  );
}
