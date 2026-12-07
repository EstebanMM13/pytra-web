import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, linkedSignal, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Params, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';

/** One row of a `StatsBarList`. */
export interface StatsBar {
  key: string | number;
  label: string;
  /** Bar length as a share (0..1) of the row with the most. */
  share: number;
  /** Figure at the end of the label line, e.g. "120 h" or a rating. */
  figure: string;
  /** Extra classes of the figure (rating tone). */
  figureClass?: string;
  /** Small line under the bar, e.g. "3 runs · average 8.1". */
  sub?: string | null;
  /** Bar colour (a CSS colour); the list tone's colour when absent. */
  color?: string | null;
  /** Shows a dot in `color` before the label (platforms). */
  dot?: boolean;
  /** Router commands the whole row links to (a chevron marks it as tappable). */
  link?: readonly (string | number)[] | null;
  /** Query params of `link` (library filters). */
  queryParams?: Params | null;
  /** Box art before the label (a studio's most played game). */
  cover?: { url: string | null; name: string } | null;
}

const TONE_COLOR = {
  brand: 'var(--pt-brand-light)',
  gold: 'var(--pt-gold)',
  danger: 'var(--pt-danger)',
} as const;

/** Rows a long stats list shows before "show all" (the length of the days-to-finish list). */
export const STATS_LIST_PREVIEW = 6;

/** Fewest rows a filling list spreads over its card's height. */
const MIN_SPREAD_ROWS = 3;

/**
 * Ranked rows built to survive narrow screens and large system fonts: the label (up to two lines,
 * never cut to one) and its figure on the first line, a full-width bar under them and an optional
 * small line below. Plain divs, no chart library. `ranked` numbers the rows (the first in the year
 * page's gold rank chip) where the order is a ranking; rows may lead with a cover. With `limit`,
 * longer lists show their first rows and a "show all (N)" toggle that expands them in place (as
 * the profile achievements do); those long lists also get a button that reverses the order (bottom
 * rows first), each row keeping its rank. `fill` is for a list in a card as tall as its neighbours: the
 * rows share the card's height and, from lg, the expanded list scrolls inside it. Content marked
 * `barListStart` goes before the rows, on the order button's line.
 */
@Component({
  selector: 'app-stats-bar-list',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, TranslatePipe, GameCover],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "fill() ? 'flex flex-1 flex-col' : 'block'" },
  template: `
    <div class="flex flex-wrap items-center gap-2" [class]="cut() !== null ? '-mt-1 mb-1' : ''">
      <ng-content select="[barListStart]" />
      @if (cut() !== null) {
        <button
          type="button"
          (click)="reversed.set(!reversed())"
          [attr.aria-pressed]="reversed()"
          class="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-text-2 hover:bg-hover"
          data-bar-order
        >
          <svg [lucideIcon]="icons.arrowUpDown" [size]="14" aria-hidden="true"></svg>
          {{ (reversed() ? 'stats.order.ascending' : 'stats.order.descending') | translate }}
        </button>
      }
    </div>
    <ul
      class="flex flex-col"
      [class]="scrolls() ? 'lg:scroll-list lg:-mx-2 lg:max-h-[calc(var(--rows)*4.7rem)] lg:pr-2! lg:pl-2' : spreads() ? 'flex-1' : ''"
      [style.--rows]="cut()"
      [attr.data-spread]="spreads() ? '' : null"
      [attr.data-scroll]="scrolls() ? '' : null"
    >
      @for (bar of visible(); track bar.key) {
        <li class="border-t border-divider first:border-t-0" [class]="spreads() ? 'flex flex-auto flex-col *:flex-1' : ''" data-bar-row>
          @if (bar.link) {
            <a
              [routerLink]="bar.link"
              [queryParams]="bar.queryParams ?? null"
              class="hover-lift -mx-2 flex items-center gap-1.5 rounded-lg px-2 py-2.5 hover:bg-hover"
              data-bar-link
            >
              <ng-container *ngTemplateOutlet="lead; context: { $implicit: bar, index: $index }" />
              <span class="block min-w-0 flex-1">
                <ng-container *ngTemplateOutlet="row; context: { $implicit: bar }" />
              </span>
              <svg [lucideIcon]="icons.chevronRight" [size]="16" class="-mr-1 shrink-0 text-faint" aria-hidden="true"></svg>
            </a>
          } @else {
            <div class="flex items-center gap-1.5 py-2.5">
              <ng-container *ngTemplateOutlet="lead; context: { $implicit: bar, index: $index }" />
              <span class="block min-w-0 flex-1">
                <ng-container *ngTemplateOutlet="row; context: { $implicit: bar }" />
              </span>
              @if (hasLinks()) {
                <!-- The chevron's room, so the figures line up with the linked rows'. -->
                <span class="-mr-1 w-4 shrink-0" aria-hidden="true" data-bar-chevron-room></span>
              }
            </div>
          }
        </li>
      }
    </ul>
    @if (cut() !== null) {
      <button
        type="button"
        (click)="expanded.set(!expanded())"
        [attr.aria-expanded]="expanded()"
        class="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-label text-text-2 hover:border-border-strong"
        data-bar-toggle
      >
        {{ (expanded() ? 'stats.showLess' : 'stats.showAll') | translate: { total: bars().length } }}
        <svg [lucideIcon]="icons.chevronDown" [size]="16" class="transition-transform" [class.rotate-180]="expanded()" aria-hidden="true"></svg>
      </button>
    }

    <!-- Rank number (the first in a gold chip, as the year page's top rated) and the cover. -->
    <ng-template #lead let-bar let-index="index">
      @if (ranked()) {
        @let rank = reverses() ? bars().length - index : index + 1;
        @if (rank === 1) {
          <span
            class="mr-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-gold-tint font-mono text-caption font-semibold text-gold-tint-fg ring-1 ring-gold/45 ring-inset"
            data-rank-first
            >1</span
          >
        } @else {
          <span class="mr-1 w-5 shrink-0 text-center font-mono text-xs text-faint" data-rank>{{ rank }}</span>
        }
      }
      @if (bar.cover; as cover) {
        <span class="mr-1.5 block shrink-0"><app-game-cover decorative size="xs" [url]="cover.url" [name]="cover.name" /></span>
      }
    </ng-template>

    <ng-template #row let-bar>
      <span class="flex items-start justify-between gap-3">
        <span class="flex min-w-0 flex-1 items-start gap-2 text-sm text-text-2">
          @if (bar.dot) {
            <span class="mt-1.5 size-2 shrink-0 rounded-full" [style.background-color]="bar.color" aria-hidden="true"></span>
          }
          <span class="min-w-0 wrap-break-word" [attr.title]="bar.label">{{ bar.label }}</span>
        </span>
        <span class="shrink-0 font-mono text-sm" [class]="bar.figureClass ?? ''">{{ bar.figure }}</span>
      </span>
      <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
        <span
          class="bar-fill block h-full rounded-full"
          [style.width.%]="bar.share * 100"
          [style.background-color]="bar.color ?? toneColor()"
        ></span>
      </span>
      @if (bar.sub) {
        <span class="mt-1.5 block text-xs text-faint" data-bar-sub>{{ bar.sub }}</span>
      }
    </ng-template>
  `,
})
export class StatsBarList {
  protected readonly icons = ICONS;
  readonly bars = input.required<readonly StatsBar[]>();
  /** Default bar colour: brand (activity), gold (ratings) or danger (abandonment). */
  readonly tone = input<keyof typeof TONE_COLOR>('brand');
  /** Numbers the rows (their order is a ranking). */
  readonly ranked = input(false, { transform: booleanAttribute });
  /** Rows shown before the "show all" toggle; null shows every row. */
  readonly limit = input<number | null>(null);
  /** Fills a flex-column card (see above). */
  readonly fill = input(false, { transform: booleanAttribute });
  protected readonly toneColor = computed(() => TONE_COLOR[this.tone()]);
  protected readonly hasLinks = computed(() => this.bars().some((bar) => bar.link));
  /** Which rows are listed (keys and labels): a new list, e.g. another ranking, starts collapsed again. */
  private readonly identity = computed(() => this.bars().map((bar) => `${bar.key}|${bar.label}`).join('\n'));
  /** Collapsed again whenever the listed rows change; a refresh of the same rows keeps it open. */
  protected readonly expanded = linkedSignal({ source: this.identity, computation: () => false });

  /** A list that only exceeds the limit by one row shows it whole (a toggle for one row is noise). */
  protected readonly cut = computed(() => {
    const limit = this.limit();
    return limit !== null && this.bars().length > limit + 1 ? limit : null;
  });
  /** Bottom rows first (only offered on long lists). */
  protected readonly reversed = signal(false);
  protected readonly reverses = computed(() => this.reversed() && this.cut() !== null);
  private readonly ordered = computed(() => (this.reverses() ? [...this.bars()].reverse() : this.bars()));
  protected readonly scrolls = computed(() => this.fill() && this.cut() !== null && this.expanded());
  /** Rows share the spare height; not with one or two, which would be pulled too far apart. */
  protected readonly spreads = computed(() => this.fill() && !this.scrolls() && this.bars().length >= MIN_SPREAD_ROWS);
  protected readonly visible = computed(() => {
    const cut = this.cut();
    return cut === null || this.expanded() ? this.ordered() : this.ordered().slice(0, cut);
  });
}
