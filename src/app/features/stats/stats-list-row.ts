import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Params, RouterLink } from '@angular/router';
import { LucideDynamicIcon, LucideIconInput } from '@lucide/angular';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { StatsFigure, StatsFigureTone } from './stats-figure';

const TONE_COLOR: Record<StatsFigureTone, string> = {
  text: 'var(--pt-brand-light)',
  brand: 'var(--pt-brand-light)',
  gold: 'var(--pt-gold)',
  danger: 'var(--pt-danger)',
};

/**
 * A linked list row of the stats section: an icon in a 36px tinted box (or a small cover), a
 * small muted label over the main value in bold (never cut: it wraps), an optional detail line
 * and labelled bar, the figure on the right in mono and a chevron when it links. Stack rows in a
 * `divide-y divide-divider` container.
 */
@Component({
  selector: 'app-stats-list-row',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, GameCover, StatsFigure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (link(); as target) {
      <a
        [routerLink]="target"
        [queryParams]="queryParams()"
        class="-mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-3 hover:bg-hover"
        data-list-row
        [attr.data-row-key]="key()"
      >
        <ng-container *ngTemplateOutlet="body" />
        <svg
          [lucideIcon]="icons.chevronRight"
          [size]="16"
          class="shrink-0 text-muted"
          aria-hidden="true"
        ></svg>
      </a>
    } @else {
      <div class="flex min-h-14 items-center gap-3 py-3" data-list-row [attr.data-row-key]="key()">
        <ng-container *ngTemplateOutlet="body" />
      </div>
    }

    <ng-template #body>
      @if (cover(); as art) {
        <span class="block shrink-0"
          ><app-game-cover decorative size="sm" [url]="art.url" [name]="art.name"
        /></span>
      } @else if (icon(); as glyph) {
        <span
          class="flex size-9 shrink-0 items-center justify-center rounded-lg"
          [style.background-color]="tint()"
          [style.color]="color()"
          aria-hidden="true"
        >
          <svg [lucideIcon]="glyph" [size]="18"></svg>
        </span>
      }
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        @if (label()) {
          <span class="text-xs text-muted">{{ label() }}</span>
        }
        <span class="text-sm leading-snug font-semibold wrap-break-word text-text" data-row-value>{{
          value()
        }}</span>
        @if (detail()) {
          <span class="text-xs text-muted" data-row-detail>{{ detail() }}</span>
        }
        @if (barPercent() !== null) {
          <span class="mt-1 flex items-center gap-2">
            <span
              class="block h-1.5 flex-1 overflow-hidden rounded-full bg-chart"
              aria-hidden="true"
            >
              <span
                class="bar-fill block h-full rounded-full"
                [style.width.%]="barPercent()"
                [style.background-color]="color()"
              ></span>
            </span>
            @if (barLabel()) {
              <span class="shrink-0 font-mono text-xs text-muted tabular-nums" data-row-bar-label>{{
                barLabel()
              }}</span>
            }
          </span>
        }
      </span>
      @if (figure()) {
        <app-stats-figure
          class="shrink-0"
          [text]="figure()!"
          size="md"
          [tone]="tone()"
          data-row-figure
        />
      }
    </ng-template>
  `,
})
export class StatsListRow {
  protected readonly icons = ICONS;
  readonly value = input.required<string>();
  readonly label = input<string | null>(null);
  readonly detail = input<string | null>(null);
  readonly icon = input<LucideIconInput | null>(null);
  readonly cover = input<{ url: string | null; name: string } | null>(null);
  readonly figure = input<string | null>(null);
  /** Colour of the figure, the icon box and the bar. */
  readonly tone = input<StatsFigureTone>('brand');
  /** Bar fill as a share (0..1); null draws no bar. */
  readonly bar = input<number | null>(null);
  /** Text beside the bar (what it measures, e.g. "34 %"). */
  readonly barLabel = input<string | null>(null);
  readonly link = input<string | readonly (string | number)[] | null>(null);
  readonly queryParams = input<Params | null>(null);
  /** Test hook (`data-row-key`). */
  readonly key = input<string | null>(null);

  protected readonly color = computed(() => TONE_COLOR[this.tone()]);
  protected readonly tint = computed(() => `color-mix(in srgb, ${this.color()} 16%, transparent)`);
  protected readonly barPercent = computed(() => {
    const share = this.bar();
    return share === null ? null : Math.max(0, Math.min(1, share)) * 100;
  });
}
