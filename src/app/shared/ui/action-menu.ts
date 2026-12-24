import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  booleanAttribute,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from './icons';

export interface ActionMenuItem<T extends string = string> {
  value: T;
  /** Already translated text (labels here often carry a count). */
  label: string;
  /** Second line saying what the action does. */
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
}

/** Room kept between the menu and the edges of the screen, and between the menu and its button. */
const EDGE = 8;
const GAP = 6;

/** Where the menu goes: under the button and aligned to its right edge, or above it when it does not fit below. */
export function menuPosition(
  trigger: { top: number; bottom: number; right: number },
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const left = Math.max(EDGE, Math.min(trigger.right - menu.width, viewport.width - menu.width - EDGE));
  const below = trigger.bottom + GAP;
  const fitsBelow = below + menu.height + EDGE <= viewport.height;
  const top = fitsBelow ? below : Math.max(EDGE, trigger.top - GAP - menu.height);
  return { left, top };
}

/**
 * "···" button with a menu of actions (`app-dropdown` picks a value instead). The menu is moved to <body>
 * while open, so neither a scrolling list nor a `card-glass` card clips it; it closes on scroll or resize
 * rather than following its button. Keyboard: arrows, Home and End move, Enter / Space run, Escape closes.
 */
@Component({
  selector: 'app-action-menu',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0',
    '(document:pointerdown)': 'onOutside($event)',
    '(window:resize)': 'close()',
  },
  template: `
    <button
      #trigger
      type="button"
      class="grid size-11 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-text disabled:opacity-50 md:size-9"
      [class]="open() ? 'bg-hover text-text' : ''"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="ariaLabel()"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown.arrowdown)="openWith($event)"
      data-menu-trigger
    >
      <svg [lucideIcon]="icons.ellipsis" [size]="18" aria-hidden="true"></svg>
    </button>

    @if (open()) {
      <div
        #menu
        role="menu"
        tabindex="-1"
        [attr.aria-label]="ariaLabel()"
        class="fixed top-0 left-0 z-50 min-w-[200px] max-w-[calc(100vw-16px)] rounded-[10px] border border-border bg-surface p-1 shadow-[0_12px_32px_#0006] outline-none"
        (keydown)="onMenuKeydown($event)"
      >
        @for (item of items(); track item.value) {
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            class="flex min-h-11 w-full flex-col items-start justify-center gap-0.5 rounded-md px-3 py-2 text-left text-label hover:bg-hover focus:bg-hover disabled:opacity-50 md:min-h-9"
            [class]="item.danger ? 'text-danger' : 'text-text-2'"
            [disabled]="item.disabled"
            [attr.data-action]="item.value"
            (click)="pick(item.value)"
          >
            <span class="font-medium">{{ item.label }}</span>
            @if (item.hint) {
              <span class="text-xs text-muted">{{ item.hint }}</span>
            }
          </button>
        }
      </div>
    }
  `,
})
export class ActionMenu<T extends string = string> {
  protected readonly icons = ICONS;

  readonly items = input.required<readonly ActionMenuItem<T>[]>();
  /** Accessible name of the button and its menu. */
  readonly ariaLabel = input.required<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly picked = output<T>();

  protected readonly open = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
  /** The menu element last moved to <body>. */
  private placed: HTMLElement | null = null;

  constructor() {
    afterRenderEffect((onCleanup) => {
      const menu = this.menu()?.nativeElement;
      if (!menu) return;
      this.placed = menu;
      this.document.body.appendChild(menu);
      const { left, top } = menuPosition(this.trigger().nativeElement.getBoundingClientRect(), menu.getBoundingClientRect(), {
        width: this.document.documentElement.clientWidth,
        height: this.document.documentElement.clientHeight,
      });
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      (this.enabledItems(menu)[0] ?? menu).focus({ preventScroll: true });
      // Capture: the scroll of an inner list does not bubble.
      const onScroll = () => this.close();
      this.document.addEventListener('scroll', onScroll, { capture: true, passive: true });
      onCleanup(() => this.document.removeEventListener('scroll', onScroll, { capture: true }));
    });
    // Moved out of the host: Angular would leave it behind if the component goes away while open.
    inject(DestroyRef).onDestroy(() => this.placed?.remove());
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected openWith(event: Event): void {
    event.preventDefault();
    this.open.set(true);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected pick(value: T): void {
    // Focus goes back first, so a dialog opened by the action returns it to the button when it closes.
    this.closeAndFocus();
    this.picked.emit(value);
  }

  protected onOutside(event: Event): void {
    const target = event.target as Node;
    if (this.open() && !this.host.contains(target) && !this.placed?.contains(target)) this.close();
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    const items = this.placed ? this.enabledItems(this.placed) : [];
    const index = items.indexOf(this.document.activeElement as HTMLElement);
    const focus = (next: number) => {
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        this.closeAndFocus();
        break;
      case 'Tab':
        this.closeAndFocus();
        break;
      case 'ArrowDown':
        focus(index + 1);
        break;
      case 'ArrowUp':
        focus(index < 0 ? -1 : index - 1);
        break;
      case 'Home':
        focus(0);
        break;
      case 'End':
        focus(-1);
        break;
    }
  }

  private closeAndFocus(): void {
    this.close();
    this.trigger().nativeElement.focus({ preventScroll: true });
  }

  private enabledItems(menu: HTMLElement): HTMLElement[] {
    return Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'));
  }
}
