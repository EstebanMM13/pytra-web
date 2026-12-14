import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsActivity } from './stats-activity';
import { StatsHabits } from './stats-habits';
import { StatsLayout } from './stats-layout';
import { StatsMonthHours } from './stats-month-hours';
import { StatsPeriodPill, statsPeriod } from './stats-period';
import { StatsRatings } from './stats-ratings';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';

/** The parts of the habits tab, in page order; each one's `id` is its anchor (`#activity`). */
export const HABITS_SECTIONS = ['activity', 'play', 'ratings'] as const;
export type HabitsSection = (typeof HABITS_SECTIONS)[number];

const SECTION_ITEMS: readonly StatsSubnavItem[] = HABITS_SECTIONS.map((key) => ({
  key,
  label: `stats.habits.sections.${key}`,
  fragment: key,
}));

/**
 * Habits tab (`/stats/habits`, any period): the diary activity (streaks, calendar, weekdays, and
 * a year's hours per month), how runs end and how long they take, and how they are rated, one
 * anchored section each (`#activity`, `#play`, `#ratings`). The section nav, in the layout's sticky
 * block, follows the scroll (the underline from `sm`, the dropdown on phones); a section scrolls clear
 * of that block, whose height the layout measures (`--stats-sticky-h`).
 * All time shows the current year's activity, with its year beside the section title.
 */
@Component({
  selector: 'app-stats-habits-page',
  imports: [StatsActivity, StatsHabits, StatsLayout, StatsMonthHours, StatsPeriodPill, StatsRatings, StatsSubnav, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-stats-layout
      tab="habits"
      [period]="period"
      [title]="'stats.habits.heading.lead' | translate"
      [highlight]="'stats.habits.heading.key' | translate"
      [subtitle]="'stats.habits.subtitle' | translate"
    >
      <app-stats-subnav statsSubnav [items]="items" [active]="active()" label="stats.habits.sections.label" />

      @let year = period.year();
      <section id="activity" class="flex scroll-mt-[calc(var(--stats-sticky-h,9rem)+0.75rem)] flex-col gap-4 md:gap-6" data-habits-section="activity">
        <h2 class="flex items-center gap-3 font-display text-title font-bold tracking-[-0.02em]">
          {{ 'stats.habits.sections.activity' | translate }}
          @if (year === null) {
            <!-- All time: the activity covers the last 12 months (a calendar needs a span). -->
            <app-stats-period-pill label="stats.activity.recent.label" data-activity-recent />
          }
        </h2>
        <app-stats-activity [year]="year">
          @if (year !== null) {
            <app-stats-month-hours [year]="year" />
          }
        </app-stats-activity>
      </section>

      <section id="play" class="flex scroll-mt-[calc(var(--stats-sticky-h,9rem)+0.75rem)] flex-col gap-4 md:gap-6" data-habits-section="play">
        <h2 class="mt-4 font-display text-title font-bold tracking-[-0.02em]">{{ 'stats.habits.sections.play' | translate }}</h2>
        <app-stats-habits [year]="year" />
      </section>

      <section id="ratings" class="flex scroll-mt-[calc(var(--stats-sticky-h,9rem)+0.75rem)] flex-col gap-4 md:gap-6" data-habits-section="ratings">
        <h2 class="mt-4 font-display text-title font-bold tracking-[-0.02em]">{{ 'stats.habits.sections.ratings' | translate }}</h2>
        <app-stats-ratings [year]="year" />
      </section>
    </app-stats-layout>
  `,
})
export class StatsHabitsPage {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly period = statsPeriod();
  protected readonly items = SECTION_ITEMS;
  /** The section in view (the URL's anchor until the page scrolls). */
  protected readonly active = signal<HabitsSection>(
    HABITS_SECTIONS.find((key) => key === inject(ActivatedRoute).snapshot.fragment) ?? HABITS_SECTIONS[0],
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      // A section is "in view" once its top passes the band just under the sticky navigation.
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.filter((e) => e.isIntersecting).map((e) => e.target.id as HabitsSection);
          if (visible.length) this.active.set(visible[visible.length - 1]);
        },
        { rootMargin: '-30% 0px -60% 0px' },
      );
      this.host.nativeElement.querySelectorAll('[data-habits-section]').forEach((el) => observer.observe(el));
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
