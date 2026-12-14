import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params } from '@angular/router';
import { StatsBackLink } from './stats-back-link';
import { StatsPeriodPill } from './stats-period';

/**
 * Title block of a stats page: a link back on the detail pages (`backLink`), the title with its key word in the brand gradient (as the dashboard
 * greeting's name) beside the period pill, the subtitle, and a projected slot beside them on wide screens, below them on phones.
 */
@Component({
  selector: 'app-stats-page-header',
  imports: [StatsBackLink, StatsPeriodPill],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between' },
  template: `
    <div class="min-w-0">
      @if (backLink(); as link) {
        <app-stats-back-link class="mb-1" [link]="link" [queryParams]="backQueryParams()" [label]="backLabel()" [aria]="backAria()" />
      }
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 class="min-w-0 font-display text-h1 leading-tight font-bold tracking-[-0.035em] wrap-break-word md:text-display">
          {{ title() }}
          @if (highlight(); as word) {
            <span class="text-figure text-brand-light">{{ word }}</span>
          }
        </h1>
        @if (period() !== undefined) {
          <app-stats-period-pill [year]="period() ?? null" />
        }
      </div>
      @if (subtitle(); as text) {
        <p class="mt-1 text-sm text-text-3">{{ text }}</p>
      }
    </div>
    <ng-content />
  `,
})
export class StatsPageHeader {
  readonly title = input.required<string>();
  /** Key word after the title, in the brand gradient ("Your" + "platforms"). */
  readonly highlight = input<string | number | null>(null);
  /** The period on screen (null: all time), shown as a pill beside the title; no pill when undefined. */
  readonly period = input<number | null | undefined>(undefined);
  readonly subtitle = input<string | null>(null);
  /** Where the back link goes, on the detail pages; null without one (the tabs move between pages). */
  readonly backLink = input<string | null>(null);
  readonly backQueryParams = input<Params | null>(null);
  /** Translation keys of the back link's text and accessible name. */
  readonly backLabel = input('');
  readonly backAria = input('');
}
