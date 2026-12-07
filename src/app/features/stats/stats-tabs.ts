import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export type StatsTab = 'summary' | 'years' | 'rankings' | 'style';

const TABS: readonly { key: StatsTab; link: string }[] = [
  { key: 'summary', link: '/stats' },
  { key: 'years', link: '/years' },
  { key: 'rankings', link: '/stats/games' },
  { key: 'style', link: '/stats/style' },
];

/**
 * The four tabs of the stats area, at the top of every one of its pages and kept on screen while
 * scrolling (a direct child of the page's `main`, so it can stick for the whole page): the all-time
 * summary, the years, the rankings and how you play and rate.
 */
@Component({
  selector: 'app-stats-tabs',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-under-top-bar sticky z-20 block' },
  template: `
    <nav
      class="grid grid-cols-4 gap-0.5 rounded-xl border border-border bg-bg/95 p-1 backdrop-blur-md md:max-w-xl"
      [attr.aria-label]="'stats.tabs.label' | translate"
      data-stats-tabs
    >
      @for (tab of tabs; track tab.key) {
        <a
          [routerLink]="tab.link"
          class="flex min-h-10 min-w-0 items-center justify-center rounded-lg px-1 text-center text-label leading-tight font-medium"
          [class]="tab.key === active() ? 'bg-brand-tint text-brand-lighter' : 'text-muted hover:text-text-2'"
          [attr.aria-current]="tab.key === active() ? 'page' : null"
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
}
