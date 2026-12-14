import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from './icons';
import { TranslatePipe } from '@ngx-translate/core';
import { CollapseBreakpoint, CollapseStateService } from '../../core/services/collapse-state.service';

let nextRegionId = 0;

/**
 * Uppercase section label followed by a rule; projects an optional right slot. Neutral text by default (gold stays meaningful: ratings, GOTY, achievements);
 * `tone="gold"` is reserved for achievement sections (gold label, fading gold rule).
 *
 * With `collapseKey` set it also renders a chevron toggle that collapses its parent card:
 * the parent gets `data-collapsed` and global CSS hides every sibling after the header
 * (see `styles.css`), so card templates need no extra wrapper. State persists per key.
 *
 * Cards sharing a desktop grid row also set the same `collapseGroup`: from the
 * `collapseGroupFrom` breakpoint up they share one row state (toggling any collapses the
 * whole row, so the row height really shrinks); below it each card collapses on its own.
 */
@Component({
  selector: 'app-section-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, LucideDynamicIcon],
  // Wraps instead of overflowing: controls that do not fit next to the label go to their own line.
  host: { class: 'flex flex-wrap items-center gap-x-3 gap-y-2' },
  template: `
    <h2
      class="max-w-full shrink-0 text-xs font-semibold tracking-[0.08em] uppercase md:text-label"
      [class]="tone() === 'gold' ? 'text-gold' : 'text-text-2'"
    >
      {{ label() }}
    </h2>
    <span
      class="h-px flex-1"
      [class]="tone() === 'gold' ? 'bg-linear-to-r from-gold-line to-transparent' : 'bg-divider'"
      aria-hidden="true"
    ></span>
    <!-- The right slot. Several controls keep some room between them. On phones they always take
         their own full-width line under the label (after the collapse toggle), each one stretched. -->
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-2 empty:hidden max-sm:order-last max-sm:w-full max-sm:*:grow max-sm:[&_button]:flex-1"
    >
      <ng-content />
    </div>
    @if (collapseKey()) {
      <button
        type="button"
        (click)="toggle()"
        class="-my-3 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-lg text-faint hover:bg-hover hover:text-text md:-my-1.5 md:-mr-1.5 md:size-8"
        [attr.aria-expanded]="!collapsed()"
        [attr.aria-controls]="regionId()"
        [attr.aria-label]="(collapsed() ? 'common.expandSection' : 'common.collapseSection') | translate: { name: label() }"
      >
        <!-- Rotated on a wrapper: the lucide directive owns the svg's class attribute and would
             drop a class bound on it at first render (a persisted collapse showed an open chevron). -->
        <span
          data-chevron
          class="grid place-items-center transition-transform duration-200 motion-reduce:transition-none"
          [class.-rotate-90]="collapsed()"
          aria-hidden="true"
        >
          <svg [lucideIcon]="icons.chevronDown" [size]="18"></svg>
        </span>
      </button>
    }
  `,
})
export class SectionHeader {
  protected readonly icons = ICONS;

  readonly label = input.required<string>();
  /** Label colour: neutral with a divider rule (default) or solid gold (achievement sections). */
  readonly tone = input<'neutral' | 'gold'>('neutral');
  /** Stable "screen.card" key; enables the collapse toggle when set. */
  readonly collapseKey = input<string>();
  /** Stable "screen.row" key shared by the cards of one multi-column grid row. */
  readonly collapseGroup = input<string>();
  /** Breakpoint from which the row lays its cards side by side (and shares state). */
  readonly collapseGroupFrom = input<CollapseBreakpoint>('md');

  private readonly store = inject(CollapseStateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly rowMode = computed(
    () => !!this.collapseGroup() && this.store.atLeast(this.collapseGroupFrom())(),
  );
  protected readonly collapsed = computed(() => {
    const key = this.collapseKey();
    if (!key) return false;
    const group = this.collapseGroup();
    return this.rowMode() && group ? this.store.rowCollapsed(group)() : this.store.collapsed(key)();
  });
  protected readonly regionId = signal('');

  constructor() {
    let previous: boolean | undefined;
    effect(() => {
      const card = this.host.parentElement;
      const collapsed = this.collapsed();
      if (!card || !this.collapseKey()) return;
      if (!card.id) card.id = `pt-collapsible-${++nextRegionId}`;
      this.regionId.set(card.id);
      card.setAttribute('data-collapsible', '');
      card.setAttribute('data-collapsed', String(collapsed));
      // Replays the reveal animation on expands after the first render (never on page load),
      // so every card of a row animates when the row is expanded from any of them.
      if (previous === true && !collapsed) {
        card.removeAttribute('data-expanding');
        void card.offsetWidth;
        card.setAttribute('data-expanding', '');
        setTimeout(() => card.removeAttribute('data-expanding'), 300);
      }
      previous = collapsed;
    });
  }

  protected toggle(): void {
    const key = this.collapseKey();
    const group = this.collapseGroup();
    if (!key) return;
    if (this.rowMode() && group) this.store.toggleRow(group);
    else this.store.toggle(key);
  }
}
