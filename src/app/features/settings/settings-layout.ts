import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../shared/ui/icons';

let nextGroupId = 0;

/**
 * A group of settings. Web: its title and description on the left, a card with the projected rows on
 * the right. Phones: a small title over the card (the description is left out).
 */
@Component({
  selector: 'app-settings-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'group', '[attr.aria-labelledby]': 'titleId' },
  template: `
    <div class="grid grid-cols-1 gap-2 md:gap-3.5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-x-10">
      <div class="flex flex-col gap-1.5 lg:pt-4">
        <h2
          [id]="titleId"
          class="text-xs font-semibold tracking-[0.08em] text-text-3 uppercase md:font-display md:text-xl md:font-bold md:tracking-[-0.02em] md:text-text md:normal-case"
        >
          {{ title() }}
        </h2>
        @if (description(); as text) {
          <p class="text-label leading-normal text-text-3 max-md:hidden">{{ text }}</p>
        }
      </div>
      <div class="min-w-0 divide-y divide-divider overflow-hidden rounded-[14px] border card-glass" [class]="danger() ? 'border-danger/40' : 'border-card-border'">
        <ng-content />
      </div>
    </div>
  `,
})
export class SettingsGroup {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  /** Red border: actions that cannot be undone. */
  readonly danger = input(false, { transform: booleanAttribute });
  protected readonly titleId = `settings-group-${nextGroupId++}`;
}

/** Web row: a label (with an optional hint under it) and its control on the right. */
@Component({
  selector: 'app-settings-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-[18px] py-3 text-sm' },
  template: `
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="font-medium">{{ label() }}</span>
      @if (hint(); as text) {
        <span class="text-xs leading-normal text-muted">{{ text }}</span>
      }
    </div>
    <ng-content />
  `,
})
export class SettingsField {
  readonly label = input.required<string>();
  readonly hint = input<string>('');
}

/** Phone row, on a button or a link: label, current value and a chevron. */
@Component({
  selector: 'button[appSettingsRow], a[appSettingsRow]',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2 text-left text-body',
    '[attr.aria-label]': 'accessibleName()',
  },
  template: `
    <span class="shrink-0">{{ label() }}</span>
    <span class="min-w-0 flex-1 truncate text-right text-sm text-text-3" data-row-value>{{ value() }}</span>
    <svg [lucideIcon]="chevron" [size]="16" class="shrink-0 text-faint" aria-hidden="true"></svg>
  `,
})
export class SettingsRow {
  readonly label = input.required<string>();
  readonly value = input<string>('');
  protected readonly chevron = ICONS.chevronRight;
  protected readonly accessibleName = computed(() => (this.value() ? `${this.label()}: ${this.value()}` : this.label()));
}
