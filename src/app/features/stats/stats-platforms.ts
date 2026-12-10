import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW } from './stats-bar-list';
import { StatsFigure } from './stats-figure';
import { statsFormat } from './stats-format';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { RankingSort, sortOptions } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { platformRows } from './stats-platform-bars';
import { statsPlatformColors } from './stats-platform-colors';
import { statsPeriod } from './stats-period';
import { statsSection } from './stats-section';
import { stackLegend, yearSegments } from './stats.logic';

/** The orders the platforms ranking offers. */
const PLATFORM_SORTS = ['hours', 'rating', 'runs'] as const satisfies readonly RankingSort[];
type PlatformSort = (typeof PLATFORM_SORTS)[number];

/**
 * Platforms ranking (`/stats/platforms`, the period in `?year=`): the platforms in a table by
 * hours, by rating or by runs (each row opens the library on that platform), and every year's
 * hours stacked by platform (each year links to its summary). Platforms of one family get
 * distinct shades of its colour.
 */
@Component({
  selector: 'app-stats-platforms',
  imports: [
    Navbar,
    RouterLink,
    TranslatePipe,
    HoursPipe,
    Skeleton,
    StatsFigure,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsRankingTable,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-platforms.html',
})
export class StatsPlatforms {
  protected readonly card = STATS_CARD;
  private readonly stats = inject(StatsService);
  protected readonly format = statsFormat();
  /** The period in the URL; null for all time. */
  protected readonly period = statsPeriod();
  protected readonly section = statsSection((year) => this.stats.getByPlatform(year), this.period);
  protected readonly state = this.section.state;
  private readonly colorOf = statsPlatformColors();
  protected readonly preview = STATS_LIST_PREVIEW;

  protected readonly sortOptions = sortOptions(PLATFORM_SORTS);
  protected readonly ranking = signal<PlatformSort>('hours');
  protected readonly columns = rankingColumns(['hours', 'rating', 'runs', 'games']);

  protected readonly rows = computed<RankingRow[]>(() =>
    platformRows(this.state().data?.platforms ?? [], { format: this.format, colorOf: this.colorOf(), sort: this.ranking(), year: this.period() }),
  );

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
