import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { Skeleton } from '../../shared/ui/skeleton';
import { latestYear } from './stats-year.logic';

/**
 * Old `/years` link: the stats summary of the most recent year with data (all time without
 * any), replacing the entry. It needs the years, so it is a page and not a route redirect.
 */
@Component({
  selector: 'app-stats-years-redirect',
  imports: [Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-skeleton class="mx-auto mt-24 block h-10 w-40 rounded-full" />`,
})
export class StatsYearsRedirect {
  constructor() {
    const router = inject(Router);
    const queryParams = inject(ActivatedRoute).snapshot.queryParams;
    inject(StatsService)
      .getYears()
      .pipe(catchError(() => of<number[]>([])))
      .subscribe((years) => {
        const year = latestYear(years);
        void router.navigate(['/stats'], { queryParams: year === null ? queryParams : { ...queryParams, year }, replaceUrl: true });
      });
  }
}
