import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

/** Shared surface of every stats card: solid, 1px border, 16px radius, 24px padding (20px on phones). */
export const STATS_CARD = 'rounded-2xl border border-border bg-surface p-5 md:p-6';

/** Heading of a stats card: small, in the secondary text colour. */
export const STATS_CARD_TITLE = 'text-sm font-semibold text-text-2';

/**
 * Section heading of the stats pages: the h2 (Bricolage 22px, the only display face besides the
 * page title) and an optional "see more" link on the right.
 */
@Component({
  selector: 'app-stats-section-head',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-baseline justify-between gap-3' },
  template: `
    <h2 class="font-display text-title leading-tight font-semibold tracking-[-0.02em]">
      {{ title() }}
    </h2>
    @if (link() && linkLabel()) {
      <a
        [routerLink]="link()"
        [queryParams]="queryParams()"
        class="-my-2 inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-brand-light hover:underline"
        data-section-link
        >{{ linkLabel() }}</a
      >
    }
  `,
})
export class StatsSectionHead {
  readonly title = input.required<string>();
  readonly link = input<string | null>(null);
  readonly linkLabel = input<string | null>(null);
  readonly queryParams = input<Params | null>(null);
}
