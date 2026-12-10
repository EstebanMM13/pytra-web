import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Fixed figure sizes (px): the stats section never shrinks a figure to make it fit. */
const SIZE_CLASS = {
  sm: 'text-sm',
  md: 'text-lg',
  lg: 'text-[28px] md:text-[32px]',
  xl: 'text-[48px] tracking-[-0.06em] md:text-[64px]',
} as const;

const UNIT_CLASS = {
  sm: 'text-xs',
  md: 'text-xs',
  lg: 'text-sm',
  xl: 'text-lg md:text-2xl',
} as const;

const TONE_CLASS = {
  text: 'text-text',
  brand: 'text-brand-light',
  gold: 'text-gold',
  danger: 'text-danger',
} as const;

export type StatsFigureSize = keyof typeof SIZE_CLASS;
export type StatsFigureTone = keyof typeof TONE_CLASS;

/** One piece of a formatted figure: a number or the unit words between numbers. */
export interface FigurePart {
  text: string;
  unit: boolean;
}

/**
 * Splits a formatted figure into its numbers and its units: "12 h 30 min" -> 12 / h / 30 / min,
 * "70 %" -> 70 / %, "8,4" -> 8,4. A text with no digit is one unit-less part (a dash).
 */
export function figureParts(text: string): FigurePart[] {
  if (!/\d/.test(text)) return [{ text, unit: false }];
  return text
    .split(/([-+]?\d[\d.,\s  ]*\d|[-+]?\d)/)
    .map((piece, i) => ({ text: piece.trim(), unit: i % 2 === 0 }))
    .filter((part) => part.text.length > 0);
}

/**
 * A stats figure: every number in Geist Mono with tabular digits at a fixed size, its units
 * (h, días, %) smaller and in the tertiary text colour. The tone colours the numbers: brand for
 * hours and activity, gold only for ratings, danger for abandonment.
 */
@Component({
  selector: 'app-stats-figure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex items-baseline gap-x-1 font-mono leading-none font-semibold tabular-nums whitespace-nowrap',
  },
  template: `
    @for (part of parts(); track $index) {
      @if (part.unit) {
        <span class="font-sans font-medium text-text-3" [class]="unitClass()">{{ part.text }}</span>
      } @else {
        <span [class]="numberClass()">{{ part.text }}</span>
      }
    }
  `,
})
export class StatsFigure {
  readonly text = input.required<string>();
  readonly size = input<StatsFigureSize>('md');
  readonly tone = input<StatsFigureTone>('text');
  protected readonly parts = computed(() => figureParts(this.text()));
  protected readonly numberClass = computed(
    () => `${SIZE_CLASS[this.size()]} ${TONE_CLASS[this.tone()]}`,
  );
  protected readonly unitClass = computed(() => UNIT_CLASS[this.size()]);
}
