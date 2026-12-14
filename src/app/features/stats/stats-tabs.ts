import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/** The topics of the stats area (N2), each one a page whatever the period. */
export type StatsTab = 'summary' | 'games' | 'collection' | 'habits';

const TABS: readonly { key: StatsTab; link: string }[] = [
  { key: 'summary', link: '/stats' },
  { key: 'games', link: '/stats/games' },
  { key: 'collection', link: '/stats/collection' },
  { key: 'habits', link: '/stats/habits' },
];

/**
 * The four topic tabs of the stats area (N2): summary, games, collection and habits. Every tab
 * keeps the period on screen (`year`). Kept on screen beside the period button by the stats layout;
 * on a 375px phone the four fit beside it with a smaller text and padding.
 */
@Component({
  selector: 'app-stats-tabs',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav
      class="grid grid-cols-4 gap-0.5 rounded-xl border border-border bg-bg/95 p-0.5 backdrop-blur-md sm:p-1"
      [attr.aria-label]="'stats.tabs.label' | translate"
      data-stats-tabs
    >
      @for (tab of tabs; track tab.key) {
        <a
          [routerLink]="tab.link"
          [queryParams]="year() === null ? {} : { year: year() }"
          class="flex min-h-9 min-w-0 items-center justify-center rounded-lg px-0.5 text-center text-[12.5px] leading-tight font-medium sm:min-h-10 sm:px-1 sm:text-label"
          [class]="tab.key === active() ? 'bg-brand-tint text-brand-lighter' : 'text-muted hover:text-text-2'"
          [attr.aria-current]="tab.key === active() ? 'true' : null"
          [attr.data-stats-tab]="tab.key"
          >{{ 'stats.tabs.' + tab.key | translate }}</a
        >
      }
    </nav>
  `,
})
export class StatsTabs {
  protected readonly tabs = TABS;
  readonly active = input.required<StatsTab>();
  /** The period every tab keeps; null for all time. */
  readonly year = input<number | null>(null);
}
