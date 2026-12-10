import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { LucideDynamicIcon, LucideIconInput } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { GameCover } from '../../shared/ui/game-cover';
import { StatsFigure, StatsFigureTone } from './stats-figure';
import { StatsListRow } from './stats-list-row';
import { STATS_BRAND, STATS_GOLD } from './stats-palette';

/** The figure columns a ranking table can show. */
export type RankingColumnKey = 'hours' | 'runHours' | 'rating' | 'runs' | 'games' | 'days' | 'last';

/** A figure column: its header (translation key) and the colour of its figures. */
export interface RankingColumn {
  key: RankingColumnKey;
  label: string;
  tone: StatsFigureTone;
}

/** Hours and activity in brand, ratings in gold, counts and years in the text colour. */
const COLUMN_TONE: Record<RankingColumnKey, StatsFigureTone> = {
  hours: 'brand',
  runHours: 'brand',
  rating: 'gold',
  runs: 'text',
  games: 'text',
  days: 'brand',
  last: 'text',
};

/** The columns of a table, in the given order. */
export function rankingColumns(keys: readonly RankingColumnKey[]): RankingColumn[] {
  return keys.map((key) => ({ key, label: `stats.rankings.col.${key}`, tone: COLUMN_TONE[key] }));
}

/** One row of a ranking table. */
export interface RankingRow {
  key: string | number;
  name: string;
  /** Muted second line under the name (e.g. "Studio · Platform"). */
  detail?: string | null;
  cover?: { url: string | null; name: string } | null;
  icon?: LucideIconInput | null;
  /** A colour dot before the name (platforms). */
  dot?: string | null;
  /** Bar length of the sort column, as a share (0..1) of the top row; null draws no bar (years). */
  share: number | null;
  /** Formatted figures by column; null shows a dash. */
  cells: Partial<Record<RankingColumnKey, string | null>>;
  link: readonly (string | number)[];
  queryParams?: Params | null;
}

const BAR_COLOR: Partial<Record<StatsFigureTone, string>> = { gold: STATS_GOLD };

/**
 * A ranking as a semantic table on wide screens: rank, name (a small cover, icon or colour dot and
 * a muted second line), the sort column with its bar and figure (its header marked with ↓), then
 * the other figure columns. On phones the same rows become list rows (name, second line, the sort
 * figure). With `limit`, a longer list shows its first rows and a footer ("10 of 312 games") with a
 * "See all" toggle; a list only one row over the limit shows whole.
 */
@Component({
  selector: 'app-stats-ranking-table',
  imports: [RouterLink, LucideDynamicIcon, TranslatePipe, GameCover, StatsFigure, StatsListRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <table class="hidden w-full border-collapse text-sm md:table" data-ranking-table>
      <caption class="sr-only">{{ caption() }}</caption>
      <thead>
        <tr class="border-b border-border text-left text-xs text-muted">
          <th scope="col" class="w-10 py-2 pr-2 font-medium">#</th>
          <th scope="col" class="py-2 pr-4 font-medium">{{ 'stats.rankings.col.name' | translate }}</th>
          @for (col of columns(); track col.key) {
            @if (col.key === sort()) {
              <th scope="col" class="w-56 py-2 pr-4 text-right font-semibold text-text-2" aria-sort="descending" [attr.data-col]="col.key" data-sort-col>
                {{ col.label | translate }} <span aria-hidden="true">↓</span>
              </th>
            } @else {
              <th scope="col" class="py-2 pr-4 text-right font-medium whitespace-nowrap last:pr-0" [attr.data-col]="col.key">{{ col.label | translate }}</th>
            }
          }
        </tr>
      </thead>
      <tbody>
        @for (row of visible(); track row.key; let i = $index) {
          <tr class="border-b border-divider last:border-b-0 hover:bg-hover" data-ranking-row [attr.data-row-key]="row.key">
            <td class="py-2 pr-2 font-mono text-xs text-muted tabular-nums" data-rank>{{ i + 1 }}</td>
            <td class="py-2 pr-4">
              <a
                [routerLink]="row.link"
                [queryParams]="row.queryParams ?? null"
                class="flex min-h-11 items-center gap-3 hover:underline"
                data-row-link
              >
                @if (row.cover; as art) {
                  <span class="block shrink-0"><app-game-cover decorative size="xs" [url]="art.url" [name]="art.name" /></span>
                } @else if (row.icon; as glyph) {
                  <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-tint text-brand-light" aria-hidden="true">
                    <svg [lucideIcon]="glyph" [size]="14"></svg>
                  </span>
                } @else if (row.dot) {
                  <span class="size-2.5 shrink-0 rounded-full" [style.background-color]="row.dot" aria-hidden="true" data-row-dot></span>
                }
                <span class="flex min-w-0 flex-col gap-0.5">
                  <span class="leading-snug font-semibold wrap-break-word text-text" data-row-name>{{ row.name }}</span>
                  @if (row.detail) {
                    <span class="text-xs text-muted" data-row-detail>{{ row.detail }}</span>
                  }
                </span>
              </a>
            </td>
            @for (col of columns(); track col.key) {
              <td class="py-2 pr-4 text-right last:pr-0" [attr.data-cell]="col.key">
                @if (col.key === sort()) {
                  <span class="flex items-center justify-end gap-3">
                    @if (row.share !== null) {
                      <span class="block h-1.5 w-24 overflow-hidden rounded-full bg-chart" aria-hidden="true">
                        <span class="bar-fill block h-full rounded-full" [style.width.%]="percent(row.share)" [style.background-color]="barColor()"></span>
                      </span>
                    }
                    <app-stats-figure class="w-20 justify-end" [text]="row.cells[col.key] ?? '—'" size="sm" [tone]="col.tone" />
                  </span>
                } @else {
                  <app-stats-figure [text]="row.cells[col.key] ?? '—'" size="sm" [tone]="col.tone" />
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>

    <div class="divide-y divide-divider md:hidden" data-ranking-list>
      @for (row of visible(); track row.key) {
        <app-stats-list-row
          [value]="row.name"
          [detail]="row.detail ?? null"
          [cover]="row.cover ?? null"
          [icon]="row.icon ?? null"
          [figure]="row.cells[sort()] ?? '—'"
          [tone]="sortTone()"
          [link]="row.link"
          [queryParams]="row.queryParams ?? null"
          [key]="'' + row.key"
        />
      }
    </div>

    @if (cut() !== null) {
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3" data-ranking-footer>
        <p class="text-xs text-muted" data-ranking-count>
          {{ 'stats.rankings.count' | translate: { shown: visible().length, total: rows().length, unit: unit() } }}
        </p>
        <button
          type="button"
          (click)="expanded.set(!expanded())"
          [attr.aria-expanded]="expanded()"
          class="-my-1 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-brand-light hover:bg-hover"
          data-ranking-toggle
        >
          {{ (expanded() ? 'stats.rankings.showLess' : 'stats.rankings.showAll') | translate }}
        </button>
      </div>
    }
  `,
})
export class StatsRankingTable {
  readonly rows = input.required<readonly RankingRow[]>();
  readonly columns = input.required<readonly RankingColumn[]>();
  /** The column the rows are ordered by: it carries the bar and the ↓. */
  readonly sort = input.required<RankingColumnKey>();
  /** Rows shown before "See all"; null shows every row. */
  readonly limit = input<number | null>(null);
  /** What the rows are, plural, for the footer ("games"). */
  readonly unit = input('');
  /** Accessible name of the table. */
  readonly caption = input('');

  protected readonly sortTone = computed(() => this.columns().find((c) => c.key === this.sort())?.tone ?? 'text');
  protected readonly barColor = computed(() => BAR_COLOR[this.sortTone()] ?? STATS_BRAND);
  /** Which rows are listed: another list (another order or ranking) starts collapsed again. */
  private readonly identity = computed(() => `${this.sort()}\n${this.rows().map((row) => row.key).join('\n')}`);
  protected readonly expanded = linkedSignal({ source: this.identity, computation: () => false });
  protected readonly cut = computed(() => {
    const limit = this.limit();
    return limit !== null && this.rows().length > limit + 1 ? limit : null;
  });
  protected readonly visible = computed(() => {
    const cut = this.cut();
    return cut === null || this.expanded() ? this.rows() : this.rows().slice(0, cut);
  });

  protected percent(share: number): number {
    return Math.max(0, Math.min(1, share)) * 100;
  }
}
