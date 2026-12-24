import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Stuck } from '../../shared/ui/stuck';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { PERIOD_PARAM, StatsPeriod } from './stats-period';
import { StatsPeriodButton } from './stats-period-button';
import { StatsPageHeader } from './stats-page-header';
import { StatsTab, StatsTabs } from './stats-tabs';

/**
 * Shell of every stats page: the navbar, then one sticky block kept on screen while scrolling (the
 * topic tabs, N2, beside the period button, N1, and under them the page's section nav, N3, projected
 * with `statsSubnav`), the page title (beside it `statsTitleEnd`, at its end `statsHeaderEnd`) and the
 * page's content (projected). The sticky block's height
 * is published as `--stats-sticky-h` on the main element, so anchored sections scroll clear of it.
 * A year without data in the URL falls back to all time with a toast.
 */
@Component({
  selector: 'app-stats-layout',
  imports: [Navbar, StatsPageHeader, StatsPeriodButton, StatsTabs, Stuck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-navbar />

    <main
      class="mx-auto flex max-w-7xl flex-col gap-4 px-5 pt-3 pb-8 md:gap-6 md:px-6 md:pt-10 md:pb-12 lg:px-10"
      [style.--stats-sticky-h.px]="stickyHeight()"
    >
      <!-- A direct child of main, so it sticks for the whole page. Its backdrop only shows while it is stuck,
           so at rest it does not cut the page's glow. -->
      <div
        #sticky
        class="pt-under-top-bar sticky z-20 -mx-5 flex flex-col gap-1.5 px-5 py-1.5 data-stuck:bg-bg/95 data-stuck:backdrop-blur-md sm:py-2 md:-mx-6 md:px-6 lg:-mx-10 lg:px-10"
        appStuck
        data-stats-sticky
      >
        <div class="flex items-center gap-2">
          <app-stats-tabs class="min-w-0 flex-1 md:max-w-xl" [active]="tab()" [year]="period().year()" />
          <app-stats-period-button class="ml-auto" [year]="period().year()" [years]="period().years()" />
        </div>
        <ng-content select="[statsSubnav]" />
      </div>
      <app-stats-page-header [title]="title()" [highlight]="highlight()" [subtitle]="subtitle()">
        <ng-container ngProjectAs="[statsTitleEnd]"><ng-content select="[statsTitleEnd]" /></ng-container>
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

  private readonly sticky = viewChild.required<ElementRef<HTMLElement>>('sticky');
  /** Height of the sticky block (tabs, period and section nav), for the anchors' scroll margin. */
  protected readonly stickyHeight = signal<number | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.sticky().nativeElement;
      const measure = () => this.stickyHeight.set(Math.round(element.getBoundingClientRect().height));
      measure();
      if (typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });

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
