import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { ICONS } from '../../shared/ui/icons';

/**
 * Link back above a stats detail page's title (a studio, to the studios ranking).
 */
@Component({
  selector: 'app-stats-back-link',
  imports: [RouterLink, TranslatePipe, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      [routerLink]="link()"
      [queryParams]="queryParams()"
      class="tap-area -ml-1 inline-flex items-center gap-0.5 rounded-md text-label text-text-3 hover:text-text"
      [attr.aria-label]="aria() | translate"
      data-stats-back
    >
      <svg [lucideIcon]="icons.chevronLeft" [size]="16" aria-hidden="true"></svg>
      {{ label() | translate }}
    </a>
  `,
})
export class StatsBackLink {
  protected readonly icons = ICONS;
  readonly link = input.required<string>();
  /** Query params of `link` (e.g. the studios page's kind). */
  readonly queryParams = input<Params | null>(null);
  /** Translation keys of the text and the accessible name. */
  readonly label = input.required<string>();
  readonly aria = input.required<string>();
}
