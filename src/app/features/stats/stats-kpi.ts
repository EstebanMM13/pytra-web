import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Params, RouterLink } from '@angular/router';
import { LucideDynamicIcon, LucideIconInput } from '@lucide/angular';
import { StatsFigure, StatsFigureTone } from './stats-figure';

const METER_COLOR: Record<StatsFigureTone, string> = {
  text: 'var(--pt-brand-light)',
  brand: 'var(--pt-brand-light)',
  gold: 'var(--pt-gold)',
  danger: 'var(--pt-danger)',
};

/**
 * Strip of indicator tiles (`app-stats-kpi`): four in a row from lg, two by two below, split by
 * 1px lines (the strip's border colour shows through a 1px gap) inside one card outline.
 */
@Component({
  selector: 'app-stats-kpi-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4',
    'data-kpi-strip': '',
  },
  template: '<ng-content />',
})
export class StatsKpiStrip {}

/**
 * An indicator tile: a small icon and label, a large mono figure, an optional help line and an
 * optional 6px meter. The whole tile links to its page when `link` is set; while `loading` the
 * figure keeps its room as a placeholder.
 */
@Component({
  selector: 'app-stats-kpi',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, StatsFigure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 bg-surface' },
  template: `
    @if (link(); as target) {
      <a
        [routerLink]="target"
        [queryParams]="queryParams()"
        class="flex min-h-11 min-w-0 flex-1 flex-col gap-2 p-5 hover:bg-hover md:p-6"
        data-kpi
        [attr.data-kpi-key]="key()"
      >
        <ng-container *ngTemplateOutlet="body" />
      </a>
    } @else {
      <div
        class="flex min-w-0 flex-1 flex-col gap-2 p-5 md:p-6"
        data-kpi
        [attr.data-kpi-key]="key()"
      >
        <ng-container *ngTemplateOutlet="body" />
      </div>
    }

    <ng-template #body>
      <span
        class="flex min-w-0 items-center gap-1.5 text-label leading-tight font-medium text-muted"
      >
        @if (icon(); as glyph) {
          <svg [lucideIcon]="glyph" [size]="14" class="shrink-0" aria-hidden="true"></svg>
        }
        <span class="min-w-0">{{ label() }}</span>
      </span>
      @if (loading()) {
        <span class="block h-8 w-20 animate-pulse rounded-md bg-chart" aria-hidden="true"></span>
      } @else {
        <app-stats-figure [text]="value() ?? '—'" size="lg" [tone]="tone()" data-kpi-value />
      }
      @if (meterPercent() !== null && !loading()) {
        <span
          class="block h-1.5 overflow-hidden rounded-full bg-chart"
          role="img"
          [attr.aria-label]="meterLabel()"
          data-kpi-meter
        >
          <span
            class="bar-fill block h-full rounded-full"
            [style.width.%]="meterPercent()"
            [style.background-color]="meterColor()"
          ></span>
        </span>
      }
      @if (hint() && !loading()) {
        <span class="text-xs leading-snug text-muted" data-kpi-hint>{{ hint() }}</span>
      }
    </ng-template>
  `,
})
export class StatsKpi {
  readonly label = input.required<string>();
  readonly icon = input<LucideIconInput | null>(null);
  /** The formatted figure ("70 %", "18 días"); null shows a dash. */
  readonly value = input<string | null>(null);
  readonly tone = input<StatsFigureTone>('text');
  readonly hint = input<string | null>(null);
  /** Meter fill as a share (0..1); null draws no meter. */
  readonly meter = input<number | null>(null);
  /** Accessible text of the meter (its percentage). */
  readonly meterLabel = input('');
  readonly link = input<string | readonly (string | number)[] | null>(null);
  readonly queryParams = input<Params | null>(null);
  readonly loading = input(false, { transform: booleanAttribute });
  /** Test hook (`data-kpi-key`). */
  readonly key = input<string | null>(null);

  protected readonly meterPercent = computed(() => {
    const share = this.meter();
    return share === null ? null : Math.max(0, Math.min(1, share)) * 100;
  });
  protected readonly meterColor = computed(() => METER_COLOR[this.tone()]);
}
