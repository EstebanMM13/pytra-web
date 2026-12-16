import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { ICONS } from '../../shared/ui/icons';
import { ModalSheet } from '../../shared/ui/modal-sheet';
import { runDateMax } from '../../shared/utils/run-dates';
import { monthLabels } from '../stats/stats-year.logic';
import { monthOf, pickerYears } from './diary.logic';

/** The `sm` breakpoint: below it the picker is a sheet, from it a popover under the title. */
const POPOVER_QUERY = '(min-width: 40rem)';

/**
 * The diary calendar's title as a button that opens a month and year picker, to jump to any month
 * without stepping through the ones between: a sheet on phones, a popover from `sm`. Picking a year
 * only changes the months on offer; picking a month emits it and closes.
 */
@Component({
  selector: 'app-diary-month-picker',
  imports: [NgTemplateOutlet, LucideDynamicIcon, TranslatePipe, ModalSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <button
      #trigger
      type="button"
      class="flex min-h-10 items-center gap-1 rounded-lg px-2 whitespace-nowrap hover:bg-hover"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open() !== null"
      [attr.title]="'diary.calendar.pickMonth' | translate"
      (click)="toggle()"
      data-month-picker-button
    >
      <span class="inline-block first-letter:uppercase" aria-live="polite">{{ title() }}</span>
      <svg [lucideIcon]="icons.chevronDown" [size]="16" class="shrink-0 text-text-3" aria-hidden="true"></svg>
    </button>

    @if (open() === 'popover') {
      <div
        #popover
        role="dialog"
        [attr.aria-label]="'diary.calendar.pickMonth' | translate"
        class="absolute top-full left-0 z-40 mt-2 w-72 rounded-xl border border-border bg-surface p-3 text-sm font-normal shadow-[0_20px_50px_#0008]"
        (keydown)="onPopoverKeydown($event)"
        data-month-picker-popover
      >
        <ng-container *ngTemplateOutlet="panel" />
      </div>
    }
    @if (open() === 'sheet') {
      <app-modal-sheet viewOnly [title]="'diary.calendar.pickMonth' | translate" (closed)="close(false)">
        <ng-container *ngTemplateOutlet="panel" />
      </app-modal-sheet>
    }

    <ng-template #panel>
      <div
        class="grid max-h-36 grid-cols-4 gap-1 overflow-y-auto"
        role="group"
        [attr.aria-label]="'diary.calendar.year' | translate"
      >
        @for (y of years(); track y) {
          <button
            type="button"
            class="min-h-10 rounded-lg font-mono text-sm"
            [class]="y === panelYear() ? 'bg-gold-tint font-semibold text-gold-tint-fg' : 'text-text-2 hover:bg-hover'"
            [attr.aria-pressed]="y === panelYear()"
            (click)="panelYear.set(y)"
            [attr.data-pick-year]="y"
          >
            {{ y }}
          </button>
        }
      </div>
      <div
        class="mt-3 grid grid-cols-3 gap-1 border-t border-border pt-3"
        role="group"
        [attr.aria-label]="'diary.calendar.month' | translate"
      >
        @for (m of months(); track m.month) {
          <button
            type="button"
            class="min-h-11 rounded-lg text-sm first-letter:uppercase disabled:opacity-35"
            [class]="m.current ? 'bg-brand-tint font-semibold text-brand-lighter' : 'text-text-2 enabled:hover:bg-hover'"
            [disabled]="m.disabled"
            [attr.aria-current]="m.current ? 'true' : null"
            (click)="pick(m.month)"
            [attr.data-pick-month]="m.month"
          >
            {{ m.label }}
          </button>
        }
      </div>
    </ng-template>
  `,
})
export class DiaryMonthPicker {
  protected readonly icons = ICONS;
  private readonly translate = inject(TranslateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popover = viewChild<ElementRef<HTMLElement>>('popover');

  /** The month on screen (1..12) and its title. */
  readonly year = input.required<number>();
  readonly month = input.required<number>();
  readonly title = input.required<string>();
  /** Last date the diary accepts (yyyy-mm-dd): later months are disabled. */
  readonly max = input(runDateMax());
  readonly picked = output<{ year: number; month: number }>();

  private readonly dataYears = toSignal(
    inject(StatsService)
      .getYears()
      .pipe(catchError(() => of<number[]>([]))),
    { initialValue: [] as number[] },
  );
  private readonly last = computed(() => monthOf(this.max())!);

  protected readonly open = signal<'popover' | 'sheet' | null>(null);
  /** The year whose months are on offer; the shown one each time the picker opens. */
  protected readonly panelYear = signal(0);
  protected readonly years = computed(() => pickerYears(this.dataYears(), this.year(), this.last().year));
  protected readonly months = computed(() => {
    const year = this.panelYear();
    const last = this.last();
    return monthLabels(this.translate.currentLang() ?? 'es', 'short').map((label, i) => ({
      month: i + 1,
      label,
      current: year === this.year() && i + 1 === this.month(),
      disabled: year > last.year || (year === last.year && i + 1 > last.month),
    }));
  });

  protected toggle(): void {
    if (this.open() !== null) {
      this.close(true);
      return;
    }
    this.panelYear.set(this.year());
    const wide = typeof matchMedia === 'function' && matchMedia(POPOVER_QUERY).matches;
    this.open.set(wide ? 'popover' : 'sheet');
    if (wide) {
      afterNextRender(() => this.popover()?.nativeElement.querySelector<HTMLElement>('[aria-current]')?.focus(), {
        injector: this.injector,
      });
    }
  }

  protected pick(month: number): void {
    const year = this.panelYear();
    this.close(true);
    if (year !== this.year() || month !== this.month()) this.picked.emit({ year, month });
  }

  /** `refocus` returns the focus to the title (the sheet restores it itself). */
  protected close(refocus: boolean): void {
    const wasPopover = this.open() === 'popover';
    this.open.set(null);
    if (refocus && wasPopover) this.trigger().nativeElement.focus();
  }

  /** Escape closes the popover; Tab stays inside it. */
  protected onPopoverKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...(this.popover()?.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
    const edge = event.shiftKey ? items[0] : items[items.length - 1];
    if (!edge || document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? items[items.length - 1] : items[0]).focus();
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() === 'popover' && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }
}
