import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { MiniBar, MiniBarChart } from '../../shared/ui/mini-bar-chart';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { monthHourBars, monthLabels } from './stats-year.logic';
import { statsSection } from './stats-section';

/**
 * A year's hours per month (runs and diary online hours, from the year summary), with the hours
 * that have no month and the online share as footnotes; each bar opens the diary on its month.
 */
@Component({
  selector: 'app-stats-month-hours',
  imports: [HoursPipe, MiniBarChart, SectionHeader, Skeleton, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let s = state().data;
    <section class="flex flex-col rounded-[14px] border border-card-border card-glass p-[18px] md:p-[22px]" data-month-hours>
      <app-section-header collapseKey="years.hoursByMonth" class="mb-3 md:mb-[18px]" [label]="'years.hoursByMonth' | translate" />
      @if (!s) {
        <app-skeleton class="h-[90px] rounded-lg md:h-[200px]" />
      } @else {
        @if (hasHours()) {
          <div class="hidden md:block">
            <app-mini-bar-chart [bars]="bars()" [height]="200" topTone="muted" dense expressive />
          </div>
          <div class="md:hidden">
            <app-mini-bar-chart [bars]="barsMobile()" [height]="90" dense expressive />
          </div>
        } @else {
          <p class="py-8 text-center text-sm text-muted">{{ 'years.noMonthHours' | translate }}</p>
        }
        @if (s.hoursWithoutMonth > 0) {
          <p class="mt-3 text-xs text-faint">{{ 'years.hoursWithoutMonth' | translate: { hours: (s.hoursWithoutMonth | hours) } }}</p>
        }
        @if (s.onlineHours; as onlineHours) {
          <p class="mt-3 text-xs text-faint">{{ 'years.onlineHours' | translate: { hours: (onlineHours | hours) } }}</p>
        }
      }
    </section>
  `,
})
export class StatsMonthHours {
  private readonly stats = inject(StatsService);
  private readonly translate = inject(TranslateService);
  readonly year = input.required<number>();
  protected readonly state = statsSection((year) => this.stats.getYearSummary(year ?? 0), this.year).state;

  private readonly lang = computed(() => (this.translate.currentLang() === 'en' ? 'en' : 'es'));
  protected readonly bars = computed<MiniBar[]>(() =>
    monthHourBars(this.state().data?.months ?? [], monthLabels(this.lang(), 'short'), this.year()),
  );
  protected readonly barsMobile = computed<MiniBar[]>(() => {
    const initials = monthLabels(this.lang(), 'initial');
    return this.bars().map((bar, i) => ({ ...bar, label: initials[i] ?? bar.label }));
  });
  protected readonly hasHours = computed(() => this.bars().some((b) => b.value > 0));
}
