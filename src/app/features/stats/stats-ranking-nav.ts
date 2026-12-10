import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Dropdown, DropdownOption } from '../../shared/ui/dropdown';
import { periodParams, statsPeriod } from './stats-period';

/** What the rankings tab ranks; each one is a page of its own (`/stats/<key>`). */
export const RANKING_KINDS = ['games', 'sagas', 'genres', 'platforms', 'studios', 'eras'] as const;
export type RankingKind = (typeof RANKING_KINDS)[number];

const KIND_OPTIONS: readonly DropdownOption<RankingKind>[] = RANKING_KINDS.map((kind) => ({
  value: kind,
  label: `stats.rankings.${kind}`,
}));

/**
 * The rankings tab's selector: one chip per ranking page; on phones a dropdown, sharing its row with
 * the page's own one if projected. Switching replaces the history entry, so
 * the back button leaves the rankings instead of walking through every one visited.
 */
@Component({
  selector: 'app-stats-ranking-nav',
  imports: [Dropdown, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex gap-2 sm:hidden">
      <app-dropdown
        stretch
        class="min-w-0 flex-1"
        [options]="options"
        [value]="active()"
        (valueChange)="open($event)"
        [ariaLabel]="'stats.rankings.label' | translate"
        data-ranking-kind
      />
      <ng-content />
    </div>
    <nav class="hidden flex-wrap gap-2 sm:flex" [attr.aria-label]="'stats.rankings.label' | translate" data-ranking-nav>
      @for (kind of kinds; track kind) {
        <a
          [routerLink]="'/stats/' + kind"
          [queryParams]="params()"
          replaceUrl
          class="flex min-h-10 min-w-0 items-center justify-center rounded-full border px-3 text-center text-label leading-tight font-medium"
          [class]="
            kind === active() ? 'border-brand bg-brand-tint text-brand-lighter' : 'border-border bg-bg text-muted hover:text-text-2'
          "
          [attr.aria-current]="kind === active() ? 'page' : null"
          >{{ 'stats.rankings.' + kind | translate }}</a
        >
      }
    </nav>
  `,
})
export class StatsRankingNav {
  private readonly router = inject(Router);
  protected readonly kinds = RANKING_KINDS;
  protected readonly options = KIND_OPTIONS;
  readonly active = input.required<RankingKind>();
  private readonly period = statsPeriod();
  protected readonly params = computed(() => periodParams(this.period()));

  protected open(kind: RankingKind): void {
    if (kind !== this.active()) {
      const queryParams = this.params();
      void this.router.navigate(['/stats', kind], queryParams ? { queryParams, replaceUrl: true } : { replaceUrl: true });
    }
  }
}
