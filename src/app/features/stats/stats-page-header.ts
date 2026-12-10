import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { Params } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsBackLink } from './stats-back-link';
import { StatsPeriodPicker, statsPeriod } from './stats-period';

/**
 * The common title block of the stats pages: "Statistics" (or a detail page's own title, under a
 * link back), a short subtitle on wide screens only and, with `period`, the period selector on the
 * right (pages whose data the API can filter by year).
 */
@Component({
  selector: 'app-stats-page-header',
  imports: [StatsBackLink, StatsPeriodPicker, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-end justify-between gap-3', 'data-stats-header': '' },
  template: `
    <div class="min-w-0">
      @if (backLink(); as link) {
        <app-stats-back-link
          class="mb-1"
          [link]="link"
          [queryParams]="backQueryParams()"
          [label]="backLabel()"
          [aria]="backAria()"
        />
      }
      <h1
        class="font-display text-[28px] leading-tight font-bold tracking-[-0.035em] wrap-break-word md:text-[40px]"
      >
        {{ title() ?? ('stats.title' | translate) }}
      </h1>
      @if (subtitle() !== '') {
        <p class="mt-1 hidden text-sm text-text-3 md:block">
          {{ subtitle() ?? ('stats.subtitle' | translate) }}
        </p>
      }
    </div>
    @if (period()) {
      <app-stats-period class="shrink-0" [value]="year()" />
    }
  `,
})
export class StatsPageHeader {
  protected readonly year = statsPeriod();
  /** A detail page's own title; "Statistics" when null. */
  readonly title = input<string | null>(null);
  /** The subtitle; the section's one when null, none when empty. */
  readonly subtitle = input<string | null>(null);
  /** Shows the period selector (only where the page's data can be filtered by year). */
  readonly period = input(false, { transform: booleanAttribute });
  /** Where the back link goes, on the detail pages. */
  readonly backLink = input<string | null>(null);
  readonly backQueryParams = input<Params | null>(null);
  /** Translation keys of the back link's text and accessible name. */
  readonly backLabel = input('');
  readonly backAria = input('');
}
