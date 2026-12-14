import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { Params, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Dropdown, DropdownOption } from '../../shared/ui/dropdown';

/**
 * A section of a stats tab (N3): either another URL (`link` plus `queryParams`) or a part of the
 * same page (`fragment`, the id of its element).
 */
export interface StatsSubnavItem {
  key: string;
  /** Translation key of its name. */
  label: string;
  link?: string;
  queryParams?: Params;
  fragment?: string;
}

/**
 * The sections of a stats tab (N3): underlined links from `sm`, a stretched dropdown on phones.
 * Switching section replaces the history entry, so the back button leaves the tab instead of
 * walking through every section visited. A section of the same page scrolls to it smoothly.
 */
@Component({
  selector: 'app-stats-subnav',
  imports: [Dropdown, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-dropdown
      stretch
      class="flex w-full sm:hidden"
      [options]="options()"
      [value]="active()"
      (valueChange)="open($event)"
      [ariaLabel]="label() | translate"
      data-subnav-select
    />
    <nav class="hidden flex-wrap gap-x-5 border-b border-border sm:flex" [attr.aria-label]="label() | translate" data-subnav>
      @for (item of items(); track item.key) {
        @if (item.fragment; as id) {
          <a
            [href]="hrefOf(id)"
            (click)="jump($event, id)"
            [class]="linkClass(item.key)"
            [attr.aria-current]="item.key === active() ? 'location' : null"
            [attr.data-subnav-item]="item.key"
            >{{ item.label | translate }}</a
          >
        } @else {
          <a
            [routerLink]="item.link"
            [queryParams]="item.queryParams ?? {}"
            replaceUrl
            [class]="linkClass(item.key)"
            [attr.aria-current]="item.key === active() ? 'page' : null"
            [attr.data-subnav-item]="item.key"
            >{{ item.label | translate }}</a
          >
        }
      }
    </nav>
  `,
})
export class StatsSubnav {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly items = input.required<readonly StatsSubnavItem[]>();
  readonly active = input.required<string>();
  /** Translation key of the nav's accessible name. */
  readonly label = input.required<string>();

  protected readonly options = computed<DropdownOption<string>[]>(() =>
    this.items().map((item) => ({ value: item.key, label: item.label })),
  );

  protected open(key: string): void {
    const item = this.items().find((i) => i.key === key);
    if (!item || key === this.active()) return;
    if (item.fragment) {
      this.goTo(item.fragment);
      return;
    }
    void this.router.navigate([item.link], { queryParams: item.queryParams ?? {}, replaceUrl: true });
  }

  protected linkClass(key: string): string {
    const base = 'tap-area -mb-px py-2.5 text-sm font-medium';
    return key === this.active()
      ? `${base} text-text shadow-[inset_0_-2px_0_var(--pt-brand-light)]`
      : `${base} text-muted hover:text-text-2`;
  }

  /** The page's URL with `#id` (a real link: it opens in a new tab too). */
  protected hrefOf(id: string): string {
    return this.location.prepareExternalUrl(`${this.router.url.split('#')[0]}#${id}`);
  }

  protected jump(event: MouseEvent, id: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.goTo(id);
  }

  /**
   * Smooth scroll to a section of the page. The URL gets its `#id` without a navigation (the
   * router's anchor scrolling would jump there instead).
   */
  private goTo(id: string): void {
    this.location.replaceState(`${this.router.url.split('#')[0]}#${id}`);
    document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }
}
