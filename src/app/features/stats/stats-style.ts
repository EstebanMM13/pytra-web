import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { Skeleton } from '../../shared/ui/skeleton';
import { statsFormat } from './stats-format';
import { StatsHabits } from './stats-habits';
import { StatsPageHeader } from './stats-page-header';
import { statsPeriod } from './stats-period';
import { StatsRatings } from './stats-ratings';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { statsSection } from './stats-section';
import { ProfileDurationUnit, emphasize, finishOutOfTen, naturalDuration, profileSegments, profileSentence } from './stats-style.logic';
import { StatsTabs } from './stats-tabs';
import { RatingTemperament, finishRate, ratingTemperament } from './stats.logic';

/** Words of the profile's median time to finish (listed in full so the keys stay greppable). */
const DURATION_KEYS: Record<ProfileDurationUnit, string> = {
  days: 'stats.style.profile.days',
  weeks: 'stats.style.profile.weeks',
  weeksHalf: 'stats.style.profile.weeksHalf',
  months: 'stats.style.profile.months',
};
const TEMPERAMENT_KEYS: Record<RatingTemperament, string> = {
  generous: 'stats.style.profile.temperament.generous',
  balanced: 'stats.style.profile.temperament.balanced',
  strict: 'stats.style.profile.temperament.strict',
};

/**
 * "Your profile": one large sentence built from the period's data, its values highlighted: how many
 * runs out of ten are finished, the median time to finish in natural words and how ratings are
 * given. A part without its data (or whose data failed to load) is left out; nothing shows without
 * any part. The blocks below show their own load errors.
 */
@Component({
  selector: 'app-stats-style-profile',
  imports: [TranslatePipe, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let segments = profile();
    @if (segments === undefined) {
      <app-skeleton class="h-[132px] rounded-2xl" data-profile-loading />
    } @else if (segments) {
      <section [class]="card" class="flex flex-col gap-2" aria-labelledby="stats-profile-label" data-profile>
        <p id="stats-profile-label" class="text-sm font-semibold text-text-2">{{ 'stats.style.profile.label' | translate }}</p>
        <!-- On one line: whitespace between the segments would show (a space before the full stop). -->
        <p class="font-display text-[30px] leading-[1.2] font-semibold tracking-[-0.02em] text-text" data-profile-sentence
          >@for (segment of segments; track $index) {@if (segment.strong) {<strong class="font-semibold text-brand-light tabular-nums">{{
            segment.text
          }}</strong>} @else {<span>{{ segment.text }}</span>}}</p
        >
      </section>
    }
  `,
})
export class StatsStyleProfile {
  protected readonly card = STATS_CARD;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  /** The year on screen; null for all time. */
  readonly year = input<number | null>(null);
  private readonly completion = statsSection((year) => this.stats.getCompletion(year), this.year);
  private readonly ratings = statsSection((year) => this.stats.getRatings(year), this.year);

  /** The sentence's segments; undefined while loading, null without any part to say. */
  protected readonly profile = computed(() => {
    const c = this.completion.state();
    const r = this.ratings.state();
    if ((!c.data && !c.failed) || (!r.data && !r.failed)) return undefined;
    const f = this.format;
    const clauses: string[] = [];
    const rate = c.data ? finishRate(c.data.completedCount, c.data.abandonedCount, c.data.triedCount ?? 0) : null;
    if (rate !== null) {
      const share = f.text('stats.style.profile.finishShare', { count: finishOutOfTen(rate) });
      clauses.push(f.text('stats.style.profile.finish', { value: emphasize(share) }));
    }
    const median = c.data?.timeToFinish.medianDays ?? null;
    if (median !== null) {
      const duration = naturalDuration(median);
      clauses.push(f.text('stats.style.profile.duration', { value: emphasize(f.plural(DURATION_KEYS[duration.unit], duration.count)) }));
    }
    const temperament = ratingTemperament(r.data && r.data.ratedCount > 0 ? r.data.mean : null);
    if (temperament) {
      clauses.push(f.text('stats.style.profile.ratings', { value: emphasize(f.text(TEMPERAMENT_KEYS[temperament])) }));
    }
    const sentence = profileSentence(clauses, f.locale());
    return sentence ? profileSegments(sentence) : null;
  });
}

/** "My style" tab (`/stats/style`): the profile sentence, then how runs end and take ("how you play"), then how they are rated. */
@Component({
  selector: 'app-stats-style',
  imports: [Navbar, TranslatePipe, StatsHabits, StatsPageHeader, StatsRatings, StatsSectionHead, StatsStyleProfile, StatsTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-navbar />

    <main class="mx-auto flex max-w-7xl flex-col gap-4 px-5 pt-3 pb-8 md:gap-6 md:px-6 md:pt-10 md:pb-12 lg:px-10">
      <app-stats-tabs active="style" />
      <app-stats-page-header period />
      <app-stats-style-profile [year]="year()" />
      <app-stats-section-head class="mt-4" [title]="'stats.style.habits' | translate" />
      <app-stats-habits [year]="year()" />
      <app-stats-section-head class="mt-4" [title]="'stats.style.ratings' | translate" />
      <app-stats-ratings [year]="year()" />
    </main>
  `,
})
export class StatsStyle {
  protected readonly year = statsPeriod();
}
