import { ChangeDetectionStrategy, Component, Signal, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, UrlTree } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';

/** The period query param of every stats page (`?year=2025`); absent for all time. */
export const PERIOD_PARAM = 'year';

/** The year in a `?year=` value, null when it is not a four-digit year. */
export function parsePeriodYear(raw: string | null | undefined): number | null {
  return raw && /^\d{4}$/.test(raw) ? Number(raw) : null;
}

/** The period of the stats pages, read from the URL (see `statsPeriod`). */
export interface StatsPeriod {
  /** The year on screen; null for all time, and for a year without data once the years load. */
  readonly year: Signal<number | null>;
  /** The year in the URL, valid or not (null without one). */
  readonly requested: Signal<number | null>;
  /** Years with data, most recent first; null while loading (an empty list when the request fails). */
  readonly years: Signal<number[] | null>;
  /** `extra` plus the period, for a `[queryParams]` binding of a link that stays in the period. */
  params(extra?: Params): Params;
  /** A link to `path` (plus `extra` query params) that keeps the period. */
  link(path: string, extra?: Params): UrlTree;
}

/**
 * The stats period, created in a component's injection context: the `?year=` of the current route
 * and the years with data. Every page of the stats area reads it, so switching tab or section keeps
 * the period and switching period keeps the tab (see `StatsPeriodButton`).
 */
export function statsPeriod(): StatsPeriod {
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const requested = toSignal(route.queryParamMap.pipe(map((params) => parsePeriodYear(params.get(PERIOD_PARAM)))), {
    initialValue: parsePeriodYear(route.snapshot.queryParamMap.get(PERIOD_PARAM)),
  });
  const years = toSignal(
    inject(StatsService)
      .getYears()
      .pipe(catchError(() => of<number[]>([]))),
    { initialValue: null },
  );
  const year = computed(() => {
    const y = requested();
    const known = years();
    return y !== null && (known === null || known.includes(y)) ? y : null;
  });
  const params = (extra: Params = {}): Params => {
    const y = year();
    return y === null ? { ...extra } : { ...extra, [PERIOD_PARAM]: y };
  };
  return {
    year,
    requested,
    years,
    params,
    link: (path, extra) => router.createUrlTree([path], { queryParams: params(extra) }),
  };
}

/**
 * A period pill: the year on a gold tint, all time (or `label`) on the brand tint. The habits page
 * marks its last-12-months activity with it.
 */
@Component({
  selector: 'app-stats-period-pill',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-label leading-5 font-semibold whitespace-nowrap',
    '[class]': "year() === null ? 'bg-brand-tint text-brand-lighter' : 'bg-gold-tint font-mono text-gold-tint-fg'",
    '[attr.data-period-pill]': "year() ?? 'all'",
  },
  template: `{{ year() ?? (label() ?? 'stats.period.all' | translate) }}`,
})
export class StatsPeriodPill {
  readonly year = input<number | null>(null);
  /** Translation key shown instead of "Todo" when there is no year (e.g. the last 12 months). */
  readonly label = input<string | null>(null);
}
