import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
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
 * The rankings tab's single control bar: on the left one pill per ranking page (the active one in
 * brand), on the right "Sort by" with one dropdown of the orders the page supports. On phones the
 * pills become a dropdown, sharing its row with the sort one. Switching pages replaces the history
 * entry, so the back button leaves the rankings instead of walking through every one visited.
 */
@Component({
  selector: 'app-stats-ranking-nav',
  imports: [Dropdown, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-2 sm:justify-between sm:gap-4', 'data-ranking-controls': '' },
  template: `
    <app-dropdown
      stretch
      class="min-w-0 flex-1 sm:hidden"
      [options]="options"
      [value]="active()"
      (valueChange)="open($event)"
      [ariaLabel]="'stats.rankings.label' | translate"
      data-ranking-kind
    />
    <nav class="hidden min-w-0 flex-wrap gap-2 sm:flex" [attr.aria-label]="'stats.rankings.label' | translate" data-ranking-nav>
      @for (kind of kinds; track kind) {
        <a
          [routerLink]="'/stats/' + kind"
          [queryParams]="params()"
          replaceUrl
          class="flex min-h-10 items-center justify-center rounded-full border px-4 text-center text-label leading-tight font-medium"
          [class]="
            kind === active()
              ? 'border-brand-light bg-brand-tint text-brand-lighter'
              : 'border-border bg-surface text-muted hover:text-text-2'
          "
          [attr.aria-current]="kind === active() ? 'page' : null"
          >{{ 'stats.rankings.' + kind | translate }}</a
        >
      }
    </nav>
    @if (sortOptions().length) {
      <div class="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
        <span class="hidden shrink-0 text-sm text-muted sm:inline" aria-hidden="true">{{ 'stats.rankings.sortBy' | translate }}</span>
        <app-dropdown
          stretch
          class="min-w-0 flex-1 sm:w-52 sm:flex-none"
          align="end"
          [options]="sortOptions()"
          [value]="sort()"
          (valueChange)="sort.set($event)"
          [ariaLabel]="'stats.rankings.sortBy' | translate"
          data-ranking-sort
        />
      </div>
    }
  `,
})
export class StatsRankingNav<T extends string = string> {
  private readonly router = inject(Router);
  protected readonly kinds = RANKING_KINDS;
  protected readonly options = KIND_OPTIONS;
  readonly active = input.required<RankingKind>();
  /** The orders the page supports; none hides "Sort by". */
  readonly sortOptions = input<readonly DropdownOption<T>[]>([]);
  /** The picked order (two-way). */
  readonly sort = model.required<T>();
  private readonly period = statsPeriod();
  protected readonly params = computed(() => periodParams(this.period()));

  protected open(kind: RankingKind): void {
    if (kind !== this.active()) {
      const queryParams = this.params();
      void this.router.navigate(['/stats', kind], queryParams ? { queryParams, replaceUrl: true } : { replaceUrl: true });
    }
  }
}
