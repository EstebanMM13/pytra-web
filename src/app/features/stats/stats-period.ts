import { ChangeDetectionStrategy, Component, Signal, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { Dropdown, DropdownOption } from '../../shared/ui/dropdown';

/** Query param of the stats period: a year, or none for all time. */
export const PERIOD_PARAM = 'year';

/** Years shown as buttons on wide screens before the rest go in "More". */
const VISIBLE_YEARS = 3;

/** The year of a `?year=` value, null for all time (missing or not a year). */
export function parsePeriod(value: string | null | undefined): number | null {
  return value && /^\d{4}$/.test(value) ? Number(value) : null;
}

/** The period in the URL (`?year=`), null for all time. Created in an injection context. */
export function statsPeriod(): Signal<number | null> {
  const route = inject(ActivatedRoute);
  // The router's query params emit on subscription: the first value is already the URL's.
  return toSignal(
    route.queryParamMap.pipe(map((params) => parsePeriod(params.get(PERIOD_PARAM)))),
    {
      initialValue: null,
    },
  );
}

/** Query params that keep the period on a link to another stats page (none for all time). */
export function periodParams(year: number | null): Record<string, number> | null {
  return year === null ? null : { [PERIOD_PARAM]: year };
}

const ALL = 'all';

/**
 * The stats period selector, written to the URL (`?year=`, none for all time) so it survives tab
 * and ranking changes: on wide screens a segmented row (all time, the last three years and "More"
 * with the older ones); on phones one dropdown.
 */
@Component({
  selector: 'app-stats-period',
  imports: [Dropdown, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'data-stats-period': '' },
  template: `
    <app-dropdown
      class="sm:hidden"
      align="end"
      [options]="allOptions()"
      [value]="current()"
      (valueChange)="pick($event)"
      [highlighted]="value() !== null"
      [ariaLabel]="'stats.period.label' | translate"
      data-period-dropdown
    />
    <div
      class="hidden items-center gap-1 rounded-xl border border-border bg-surface p-1 sm:flex"
      role="group"
      [attr.aria-label]="'stats.period.label' | translate"
    >
      @for (option of shown(); track option.value) {
        <button
          type="button"
          class="min-h-9 rounded-lg px-3 text-label font-medium tabular-nums"
          [class]="
            option.value === current()
              ? 'bg-brand-tint text-brand-lighter'
              : 'text-muted hover:text-text-2'
          "
          [attr.aria-pressed]="option.value === current()"
          [attr.data-period]="option.value"
          (click)="pick(option.value)"
        >
          {{ option.label | translate }}
        </button>
      }
      @if (more().length) {
        <app-dropdown
          align="end"
          class="[&_button]:border-transparent [&_button]:py-[5px]"
          [options]="more()"
          [value]="moreValue()"
          (valueChange)="pick($event)"
          [prefix]="moreValue() ? '' : ('stats.period.more' | translate)"
          [highlighted]="!!moreValue()"
          [ariaLabel]="'stats.period.more' | translate"
          data-period-more
        />
      }
    </div>
  `,
})
export class StatsPeriodPicker {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly value = input.required<number | null>();

  private readonly years = toSignal(
    inject(StatsService)
      .getYears()
      .pipe(catchError(() => of<number[]>([]))),
    { initialValue: [] as number[] },
  );

  /** Played years, newest first, plus the year in the URL if it is not among them. */
  private readonly yearList = computed(() => {
    const value = this.value();
    const years = new Set(this.years());
    if (value !== null) years.add(value);
    return [...years].sort((a, b) => b - a);
  });

  protected readonly current = computed(() => (this.value() === null ? ALL : String(this.value())));
  protected readonly allOptions = computed<DropdownOption[]>(() => [
    { value: ALL, label: 'stats.period.all' },
    ...this.yearList().map((y) => ({ value: String(y), label: String(y) })),
  ]);
  protected readonly shown = computed(() => this.allOptions().slice(0, VISIBLE_YEARS + 1));
  protected readonly more = computed(() => this.allOptions().slice(VISIBLE_YEARS + 1));
  protected readonly moreValue = computed(() =>
    this.more().some((o) => o.value === this.current()) ? this.current() : '',
  );

  protected pick(value: string): void {
    const year = value === ALL ? null : parsePeriod(value);
    if (year === this.value()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [PERIOD_PARAM]: year },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
