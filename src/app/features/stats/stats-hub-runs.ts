import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { RunOutcomeCounts, RunOutcomeKey, runOutcomes } from './stats-year.logic';

/** Each outcome's status colour and label, the same on every screen and theme. */
const OUTCOME_LOOK: Record<RunOutcomeKey, { label: string; color: string }> = {
  completed: { label: 'years.stats.completed', color: 'var(--pt-success)' },
  tried: { label: 'years.stats.tried', color: 'var(--pt-tried)' },
  abandoned: { label: 'years.stats.abandoned', color: 'var(--pt-danger)' },
  inProgress: { label: 'years.stats.inProgress', color: 'var(--pt-brand-light)' },
};

/**
 * The runs of the stats summary's hero: how many and of how many games, and how they ended as a
 * stacked bar over its legend (each count in its status colour, muted at zero).
 */
@Component({
  selector: 'app-stats-hub-runs',
  imports: [TranslatePipe, TranslatePluralPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col gap-3.5', 'data-hub-runs': '' },
  template: `
    <p class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span
        class="font-display text-hero leading-none font-bold tracking-[-0.03em] md:text-display"
        data-hub-runs-total
        >{{ total() }}</span
      >
      <span class="text-sm text-text-3"
        >{{ 'stats.hub.hero.runs' | translatePlural: total() }} ·
        {{ 'stats.hub.hero.distinctGames' | translatePlural: games() }}</span
      >
    </p>
    <div
      class="flex h-2.5 gap-[3px]"
      role="img"
      [attr.aria-label]="'stats.hub.hero.outcomes' | translate: ariaCounts()"
    >
      @for (o of outcomes(); track o.key) {
        @if (o.count > 0) {
          <span
            class="bar-fill h-full min-w-1 basis-0 rounded-[3px]"
            [style.flex-grow]="o.share"
            [style.background-color]="o.color"
            data-hub-outcome-bar
          ></span>
        }
      }
    </div>
    <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      @for (o of outcomes(); track o.key) {
        <div class="flex min-w-0 flex-col gap-0.5" data-hub-outcome>
          <dt class="flex items-center gap-1.5 text-xs text-text-3">
            <span
              class="size-2 shrink-0 rounded-[2px]"
              [style.background-color]="o.color"
              aria-hidden="true"
            ></span>
            {{ o.label | translate }}
          </dt>
          <dd
            class="font-display text-2xl leading-[1.1] font-bold"
            [class.text-muted]="!o.count"
            [style.color]="o.count ? o.color : null"
          >
            {{ o.count }}
          </dd>
        </div>
      }
    </dl>
  `,
})
export class StatsHubRuns {
  /** Every run of the period; the bar splits the sum of the outcomes, which may differ. */
  readonly total = input.required<number>();
  /** Distinct games of those runs. */
  readonly games = input.required<number>();
  readonly counts = input.required<RunOutcomeCounts>();

  protected readonly outcomes = computed(() =>
    runOutcomes(this.counts()).map((outcome) => ({ ...outcome, ...OUTCOME_LOOK[outcome.key] })),
  );
  protected readonly ariaCounts = computed(() =>
    Object.fromEntries(this.outcomes().map((o) => [o.key, o.count])),
  );
}
