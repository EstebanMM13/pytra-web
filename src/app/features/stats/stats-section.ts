import { Signal, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, combineLatest, map, merge, of, startWith, switchMap } from 'rxjs';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';

/** What a section shows for the viewed year: `data` null with `failed` false while loading. */
export interface SectionState<T> {
  year: number | null;
  data: T | null;
  failed: boolean;
}

/**
 * Shared loading of the stats sections, created in a component's injection context: the section's
 * data for `year` (null: all time), reloaded on year changes, retries and runs saved elsewhere.
 */
export function statsSection<T>(load: (year: number | null) => Observable<T>, year: Signal<number | null> = signal(null)) {
  const saved$ = inject(RunFormLauncher).saved$;
  const retry$ = new Subject<void>();

  const state = toSignal(
    combineLatest([toObservable(year), merge(retry$, saved$).pipe(startWith(null))]).pipe(
      switchMap(([y]) =>
        load(y).pipe(
          map((data): SectionState<T> => ({ year: y, data, failed: false })),
          catchError(() => of<SectionState<T>>({ year: y, data: null, failed: true })),
        ),
      ),
    ),
    { initialValue: null },
  );
  // A reload keeps showing the previous data until the new one arrives; a year change shows the
  // loading state instead of the other year's figures.
  const current = computed<SectionState<T>>(() => {
    const last = state();
    return last && last.year === year() ? last : { year: year(), data: null, failed: false };
  });

  return {
    state: current,
    retry(): void {
      retry$.next();
    },
  };
}
