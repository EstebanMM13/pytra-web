import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, Subscription, catchError, combineLatest, merge, of, startWith, switchMap } from 'rxjs';
import { RunListItem, RunListOrder } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { ICONS } from '../../shared/ui/icons';
import { RunRow } from '../../shared/ui/run-row';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatsLoadError } from './stats-load-error';
import { ROLE_TEXT, yearRunRole } from './stats-year.logic';

/** Rows before "show all". */
export const ALL_RUNS_PREVIEW = 10;
/** Runs asked per request: the API's largest page, so a long history takes few requests. */
export const ALL_RUNS_PAGE_SIZE = 50;

/**
 * Every run of the user (the games tab without a year): newest first unless flipped, ten rows until
 * "show all". The API serves a page at a time, so only the first page is read on open and the next
 * ones when asked; a saved run reloads the first page.
 */
@Component({
  selector: 'app-stats-all-runs',
  imports: [LucideDynamicIcon, RouterLink, RunRow, SectionHeader, Skeleton, StatsLoadError, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './stats-all-runs.html',
  styleUrls: ['./stats-year.css'],
})
export class StatsAllRuns {
  protected readonly icons = ICONS;
  protected readonly roleText = ROLE_TEXT;
  protected readonly preview = ALL_RUNS_PREVIEW;
  private readonly stats = inject(StatsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly order = signal<RunListOrder>('newest');
  /** The runs read so far, in order; null until the first page arrives. */
  protected readonly runs = signal<RunListItem[] | null>(null);
  protected readonly total = signal(0);
  protected readonly failed = signal(false);
  /** A next page is on its way. */
  protected readonly loadingMore = signal(false);
  protected readonly expanded = signal(false);
  private readonly retry$ = new Subject<void>();
  private more: Subscription | null = null;

  protected readonly visibleRuns = computed(() => {
    const runs = this.runs() ?? [];
    return this.expanded() ? runs : runs.slice(0, ALL_RUNS_PREVIEW);
  });
  /** Runs not read yet: the next "show more" asks up to a page of them. */
  protected readonly unread = computed(() => this.total() - (this.runs()?.length ?? 0));
  protected readonly nextCount = computed(() => Math.min(ALL_RUNS_PAGE_SIZE, this.unread()));

  constructor() {
    combineLatest([
      toObservable(this.order),
      merge(this.retry$, inject(RunFormLauncher).saved$).pipe(startWith(null)),
    ])
      .pipe(
        switchMap(([order]) => {
          this.cancelMore();
          this.runs.set(null);
          this.failed.set(false);
          return this.stats.getRuns(0, ALL_RUNS_PAGE_SIZE, order).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        if (page === null) {
          this.failed.set(true);
          return;
        }
        this.runs.set(page.items);
        this.total.set(page.total);
      });
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected flipOrder(): void {
    this.order.set(this.order() === 'newest' ? 'oldest' : 'newest');
  }

  /** Expands the preview, then reads the next page each time until every run is listed; the last tap collapses. */
  protected toggle(): void {
    if (!this.expanded()) {
      this.expanded.set(true);
    } else if (this.unread() > 0) {
      this.loadMore();
    } else {
      this.expanded.set(false);
    }
  }

  private loadMore(): void {
    const runs = this.runs();
    if (!runs || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.more = this.stats
      .getRuns(Math.floor(runs.length / ALL_RUNS_PAGE_SIZE), ALL_RUNS_PAGE_SIZE, this.order())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          // Pages are whole: the next one starts right after the runs already read.
          this.runs.set([...runs, ...page.items]);
          this.total.set(page.total);
          this.loadingMore.set(false);
        },
        error: () => this.loadingMore.set(false),
      });
  }

  private cancelMore(): void {
    this.more?.unsubscribe();
    this.more = null;
    this.loadingMore.set(false);
  }

  /** "Run 1 · 2024": the run's year (its own field, else its end, else its start). */
  protected runMeta(run: RunListItem): string {
    const year = run.year ?? (run.endDate ?? run.startDate)?.slice(0, 4);
    return year ? `${run.runLabel} · ${year}` : run.runLabel;
  }

  protected runRole(run: RunListItem) {
    return yearRunRole({ status: run.status });
  }
}
