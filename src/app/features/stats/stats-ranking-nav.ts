import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/** What the rankings tab ranks; each one is a page of its own (`/stats/<key>`). */
export const RANKING_KINDS = ['games', 'sagas', 'genres', 'platforms', 'studios', 'eras'] as const;
export type RankingKind = (typeof RANKING_KINDS)[number];

/**
 * The rankings tab's selector: one chip per ranking page. Switching replaces the history entry, so
 * the back button leaves the rankings instead of walking through every one visited.
 */
@Component({
  selector: 'app-stats-ranking-nav',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav class="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" [attr.aria-label]="'stats.rankings.label' | translate" data-ranking-nav>
      @for (kind of kinds; track kind) {
        <a
          [routerLink]="'/stats/' + kind"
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
  protected readonly kinds = RANKING_KINDS;
  readonly active = input.required<RankingKind>();
}
