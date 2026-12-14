import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { ICONS } from '../../shared/ui/icons';
import { ModalSheet } from '../../shared/ui/modal-sheet';
import { PERIOD_PARAM } from './stats-period';

/** The `sm` breakpoint: below it the picker is a sheet, from it a popover under the button. */
const POPOVER_QUERY = '(min-width: 40rem)';

const FOCUSABLE = 'button:not([disabled])';

/**
 * The period of the stats pages (N1), a button at the end of the sticky tab row: «Todo el
 * historial» («Todo» on phones) on the brand tint, or the year in mono on the gold tint. It opens
 * the period picker: a sheet on phones, a popover anchored to the button from `sm`. The picker
 * lists all time first, then every year with data (newest first) with its hours; picking one
 * changes only `?year=` (the page, its other params and its anchor stay) in a new history entry.
 */
@Component({
  selector: 'app-stats-period-button',
  imports: [NgTemplateOutlet, LucideDynamicIcon, TranslatePipe, HoursPipe, ModalSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block shrink-0',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <button
      #trigger
      type="button"
      class="flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 text-label leading-tight font-semibold whitespace-nowrap sm:px-3"
      [class]="
        year() === null
          ? 'border-brand/40 bg-brand-tint text-brand-lighter'
          : 'border-gold-card-border bg-gold-tint font-mono text-gold-tint-fg'
      "
      aria-haspopup="dialog"
      [attr.aria-expanded]="open() !== null"
      [attr.aria-label]="'stats.period.button' | translate: { period: year() ?? ('stats.period.all' | translate) }"
      (click)="toggle()"
      data-period-button
      [attr.data-period]="year() ?? 'all'"
    >
      <svg [lucideIcon]="icons.calendar" [size]="15" class="hidden shrink-0 sm:block" aria-hidden="true"></svg>
      @if (year(); as y) {
        <span>{{ y }}</span>
      } @else {
        <span class="sm:hidden">{{ 'stats.period.short' | translate }}</span>
        <span class="hidden sm:inline">{{ 'stats.period.all' | translate }}</span>
      }
      <svg [lucideIcon]="icons.chevronDown" [size]="14" class="shrink-0 opacity-70" aria-hidden="true"></svg>
    </button>

    @if (open() === 'popover') {
      <div
        #popover
        role="dialog"
        [attr.aria-label]="'stats.period.label' | translate"
        class="absolute top-full right-0 z-40 mt-2 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-[0_20px_50px_#0008]"
        (keydown)="onPopoverKeydown($event)"
        data-period-popover
      >
        <ng-container *ngTemplateOutlet="optionList" />
      </div>
    }
    @if (open() === 'sheet') {
      <app-modal-sheet viewOnly [title]="'stats.period.label' | translate" (closed)="close(false)" data-period-sheet>
        <ng-container *ngTemplateOutlet="optionList" />
      </app-modal-sheet>
    }

    <ng-template #optionList>
      <ul class="flex flex-col gap-0.5" data-period-options>
        @for (option of options(); track option.key) {
          <li>
            <button
              type="button"
              class="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-hover"
              [class]="option.year === year() ? 'text-text font-semibold' : 'text-text-2'"
              [attr.aria-current]="option.year === year() ? 'true' : null"
              (click)="pick(option.year)"
              [attr.data-period-option]="option.key"
            >
              <!-- The check keeps its room on every option, so the names line up. -->
              <span class="flex size-4 shrink-0 text-brand-light" aria-hidden="true">
                @if (option.year === year()) {
                  <svg [lucideIcon]="icons.check" [size]="16" data-period-check></svg>
                }
              </span>
              @if (option.year === null) {
                <span class="min-w-0 flex-1 truncate">{{ 'stats.period.all' | translate }}</span>
              } @else {
                <span class="min-w-0 flex-1 font-mono">{{ option.year }}</span>
                @if (option.hours !== null) {
                  <span class="shrink-0 font-mono text-xs text-muted" data-period-hours>{{ option.hours | hours }}</span>
                }
              }
            </button>
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class StatsPeriodButton {
  protected readonly icons = ICONS;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popover = viewChild<ElementRef<HTMLElement>>('popover');

  /** The year on screen (null: all time) and the years with data (null while loading). */
  readonly year = input<number | null>(null);
  readonly years = input<number[] | null>(null);

  /** Hours per year, for the picker's right column (nothing when the request fails). */
  private readonly hoursByYear = toSignal(
    inject(StatsService)
      .getByYear()
      .pipe(
        map((years) => new Map(years.map((y) => [y.year, y.totalHours]))),
        catchError(() => of(new Map<number, number>())),
      ),
    { initialValue: new Map<number, number>() },
  );

  /** The open picker: a popover (from `sm`) or a sheet (phones); null when closed. */
  protected readonly open = signal<'popover' | 'sheet' | null>(null);

  protected readonly options = computed(() => [
    { key: 'all', year: null, hours: null },
    ...(this.years() ?? []).map((y) => ({ key: String(y), year: y, hours: this.hoursByYear().get(y) ?? null })),
  ]);

  protected toggle(): void {
    if (this.open() !== null) {
      this.close(true);
      return;
    }
    const wide = typeof matchMedia === 'function' && matchMedia(POPOVER_QUERY).matches;
    this.open.set(wide ? 'popover' : 'sheet');
    if (wide) {
      // The active option takes the focus once the popover is on screen (focus moves into the dialog).
      afterNextRender(() => this.focusables(true)[0]?.focus(), { injector: this.injector });
    }
  }

  protected pick(year: number | null): void {
    this.close(true);
    if (year === this.year()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [PERIOD_PARAM]: year },
      queryParamsHandling: 'merge',
      preserveFragment: true,
    });
  }

  /** Closes the picker; `refocus` returns the focus to the button (the sheet restores it itself). */
  protected close(refocus: boolean): void {
    const wasPopover = this.open() === 'popover';
    this.open.set(null);
    if (refocus && wasPopover) this.trigger().nativeElement.focus();
  }

  /** Escape closes the popover; Tab stays inside it (a focus trap, like the sheet's). */
  protected onPopoverKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const items = this.focusables(false);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /** A click outside the button and its popover closes the popover (the sheet has its own overlay). */
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() === 'popover' && !this.host.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }

  /** The popover's options, the active one first when `activeFirst`. */
  private focusables(activeFirst: boolean): HTMLElement[] {
    const panel = this.popover()?.nativeElement;
    if (!panel) return [];
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const current = items.find((item) => item.hasAttribute('aria-current'));
    return activeFirst && current ? [current, ...items.filter((item) => item !== current)] : items;
  }
}
