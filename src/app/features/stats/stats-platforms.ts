import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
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
import { StatsPageHeader } from './stats-page-header';
import { RANKING_OPTIONS, RankingMode } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { StatsTabs } from './stats-tabs';
import { platformBars } from './stats-platform-bars';
import { statsPlatformColors } from './stats-platform-colors';
import { statsPeriod } from './stats-period';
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
 * Platforms ranking (`/stats/platforms`, all time): a ring of the share of hours per platform (the
 * top one in its hole), then the platforms ranked by hours or by rating (each row opens the library
 * on that platform), and every year's hours stacked by platform (each year links to its summary). Platforms of one family get
 * distinct shades of its colour.
 */
@Component({
  selector: 'app-stats-platforms',
  imports: [
    Navbar,
    RouterLink,
    TranslatePipe,
    HoursPipe,
    SectionHeader,
    Skeleton,
    StatsBarList,
    StatsDonut,
    StatsHero,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsTabs,
    Segmented,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-platforms.html',
})
export class StatsPlatforms {
  protected readonly icons = ICONS;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  /** The period in the URL; null for all time. */
  protected readonly period = statsPeriod();
  protected readonly section = statsSection((year) => this.stats.getByPlatform(year), this.period);
  protected readonly state = this.section.state;
  private readonly colorOf = statsPlatformColors();
  protected readonly preview = STATS_LIST_PREVIEW;

  protected readonly rankingOptions = RANKING_OPTIONS;
  protected readonly ranking = signal<RankingMode>('hours');

  protected readonly rows = computed<StatsBar[]>(() =>
    platformBars(this.state().data?.platforms ?? [], { format: this.format, colorOf: this.colorOf(), mode: this.ranking(), year: this.period() }),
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
