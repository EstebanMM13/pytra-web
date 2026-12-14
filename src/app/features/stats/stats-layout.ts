import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { PERIOD_PARAM, StatsPeriod, StatsPeriodNav } from './stats-period';
import { StatsPageHeader } from './stats-page-header';
import { StatsTab, StatsTabs } from './stats-tabs';

/**
 * Shell of every stats page: the navbar, then the period chips (N1) and the topic tabs (N2) kept
 * on screen together while scrolling, the page title with its period pill, and the page's content
 * (projected; its section nav, N3, first). A year without data in the URL falls back to all time
 * with a toast.
 */
@Component({
  selector: 'app-stats-layout',
  imports: [Navbar, StatsPageHeader, StatsPeriodNav, StatsTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-navbar />

    <main class="mx-auto flex max-w-7xl flex-col gap-4 px-5 pt-3 pb-8 md:gap-6 md:px-6 md:pt-10 md:pb-12 lg:px-10">
      <!-- A direct child of main, so it sticks for the whole page. -->
      <div class="pt-under-top-bar sticky z-20 -mx-5 flex flex-col gap-2 bg-bg/95 px-5 py-2 backdrop-blur-md md:-mx-6 md:px-6 lg:-mx-10 lg:px-10" data-stats-sticky>
        <app-stats-period [year]="period().year()" [years]="period().years()" />
        <app-stats-tabs [active]="tab()" [year]="period().year()" />
      </div>
      <app-stats-page-header [title]="title()" [highlight]="highlight()" [subtitle]="subtitle()" [period]="period().year()">
        <ng-content select="[statsHeaderEnd]" />
      </app-stats-page-header>
      <ng-content />
    </main>
  `,
})
export class StatsLayout {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  readonly tab = input.required<StatsTab>();
  /** The page's period (its `statsPeriod()`). */
  readonly period = input.required<StatsPeriod>();
  readonly title = input.required<string>();
  readonly highlight = input<string | number | null>(null);
  readonly subtitle = input<string | null>(null);

  constructor() {
    // A year without data (or a typo): all time instead, replacing the entry.
    effect(() => {
      const requested = this.period().requested();
      const years = this.period().years();
      if (requested === null || years === null || years.includes(requested)) return;
      this.toast.show(this.translate.instant('stats.period.invalid', { year: requested }), 'info');
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { [PERIOD_PARAM]: null },
        queryParamsHandling: 'merge',
        preserveFragment: true,
        replaceUrl: true,
      });
    });
  }
}
