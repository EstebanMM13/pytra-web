import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { periodParams, statsPeriod } from './stats-period';

export type StatsTab = 'summary' | 'rankings' | 'style';

const TABS: readonly { key: StatsTab; link: string }[] = [
  { key: 'summary', link: '/stats' },
  { key: 'rankings', link: '/stats/games' },
  { key: 'style', link: '/stats/style' },
];

/**
 * The three tabs of the stats area (summary, rankings, my style), underlined, at the top of every
 * one of its pages and kept on screen while scrolling (a direct child of the page's `main`). The
 * links keep the period in the URL. The years pages (`/years`) show them with none current.
 */
@Component({
  selector: 'app-stats-tabs',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-under-top-bar sticky z-20 block bg-bg/95 backdrop-blur-md' },
  template: `
    <nav
      class="flex gap-6 border-b border-border"
      [attr.aria-label]="'stats.tabs.label' | translate"
      data-stats-tabs
    >
      @for (tab of tabs; track tab.key) {
        <a
          [routerLink]="tab.link"
          [queryParams]="params()"
          class="-mb-px flex min-h-11 items-center border-b-2 text-sm font-medium"
          [class]="
            tab.key === active()
              ? 'border-brand-light text-text'
              : 'border-transparent text-muted hover:text-text-2'
          "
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
  private readonly period = statsPeriod();
  readonly active = input<StatsTab | null>(null);
  protected readonly params = computed(() => periodParams(this.period()));
}
