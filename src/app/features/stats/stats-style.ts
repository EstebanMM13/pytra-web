import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsHabits } from './stats-habits';
import { StatsPageHeader } from './stats-page-header';
import { StatsRatings } from './stats-ratings';
import { StatsTabs } from './stats-tabs';

/** "My style" tab (`/stats/style`, all time): how runs end and how long they take, then how they are rated. */
@Component({
  selector: 'app-stats-style',
  imports: [Navbar, TranslatePipe, StatsHabits, StatsPageHeader, StatsRatings, StatsTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-navbar />

    <main class="mx-auto flex max-w-7xl flex-col gap-4 px-5 pt-3 pb-8 md:gap-6 md:px-6 md:pt-10 md:pb-12 lg:px-10">
      <app-stats-tabs active="style" />
      <app-stats-page-header
        [title]="'stats.style.heading.lead' | translate"
        [highlight]="'stats.style.heading.key' | translate"
        [eyebrow]="'stats.allTime' | translate"
        [subtitle]="'stats.style.subtitle' | translate"
      />
      <h2 class="font-display text-title font-bold tracking-[-0.02em]">{{ 'stats.style.habits' | translate }}</h2>
      <app-stats-habits />
      <h2 class="mt-4 font-display text-title font-bold tracking-[-0.02em]">{{ 'stats.style.ratings' | translate }}</h2>
      <app-stats-ratings />
    </main>
  `,
})
export class StatsStyle {}
