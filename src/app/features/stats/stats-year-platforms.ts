import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW, StatsBar, StatsBarList } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { StatsLoadError } from './stats-load-error';
import { platformBars } from './stats-platform-bars';
import { statsPlatformColors } from './stats-platform-colors';
import { statsSection } from './stats-section';

/** A year's platforms ranked by hours (the year page's detail); each opens the library on it and the year. */
@Component({
  selector: 'app-stats-year-platforms',
  imports: [TranslatePipe, SectionHeader, Skeleton, StatsBarList, StatsLoadError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let s = state();
    @if (s.data) {
      <section class="rounded-[14px] border border-card-border card-glass p-[18px] md:p-[22px]">
        <app-section-header class="mb-3" [label]="'stats.rankings.platforms' | translate" />
        @if (rows().length) {
          <app-stats-bar-list [bars]="rows()" [limit]="preview" ranked data-platform-list />
        } @else {
          <p class="py-6 text-center text-sm text-muted">{{ 'stats.platforms.empty' | translate }}</p>
        }
      </section>
    } @else if (s.failed) {
      <app-stats-load-error (retry)="section.retry()" />
    } @else {
      <app-skeleton class="h-[200px] rounded-[14px]" />
    }
  `,
})
export class StatsYearPlatforms {
  readonly year = input.required<number>();
  protected readonly preview = STATS_LIST_PREVIEW;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  private readonly colorOf = statsPlatformColors();
  protected readonly section = statsSection((year) => this.stats.getByPlatform(year), this.year);
  protected readonly state = this.section.state;
  protected readonly rows = computed<StatsBar[]>(() =>
    platformBars(this.state().data?.platforms ?? [], {
      format: this.format,
      colorOf: this.colorOf(),
      mode: 'hours',
      year: this.state().year,
    }),
  );
}
