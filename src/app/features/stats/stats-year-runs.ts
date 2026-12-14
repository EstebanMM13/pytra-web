import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { YearExperience } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { formatHours } from '../../shared/pipes/hours.pipe';
import { ICONS } from '../../shared/ui/icons';
import { RunRow } from '../../shared/ui/run-row';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingLocale } from '../../shared/utils/rating-format';
import { StatsLoadError } from './stats-load-error';
import { statsSection } from './stats-section';
import { ROLE_TEXT, sortYearRuns, yearRunRole } from './stats-year.logic';

/** Rows before "show all". */
const RUNS_PREVIEW = 10;

/**
 * Every run played in a year (the games tab with a year picked): oldest first unless flipped, ten
 * rows until "show all", each with what it was that year (credits, abandoned, postgame, playing)
 * and the year's share of its hours. Each row opens its run.
 */
@Component({
  selector: 'app-stats-year-runs',
  imports: [LucideDynamicIcon, RouterLink, RunRow, SectionHeader, Skeleton, StatsLoadError, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './stats-year-runs.html',
  styleUrls: ['./stats-year.css'],
})
export class StatsYearRuns {
  protected readonly icons = ICONS;
  private readonly stats = inject(StatsService);
  private readonly translate = inject(TranslateService);
  readonly year = input.required<number>();

  private readonly section = statsSection((year) => this.stats.getYearSummary(year ?? 0), this.year);
  protected readonly summary = computed(() => this.section.state().data);
  protected readonly failed = computed(() => this.section.state().failed);
  protected retry(): void {
    this.section.retry();
  }

  protected readonly roleText = ROLE_TEXT;
  protected readonly runRole = yearRunRole;
  protected readonly showAllRuns = signal(false);
  /** Played-in-the-year list order: oldest first unless the viewer flips it. */
  protected readonly runsNewestFirst = signal(false);
  private readonly orderedRuns = computed(() => {
    const s = this.summary();
    return s ? sortYearRuns(s.experiences, s.year, this.runsNewestFirst()) : [];
  });
  protected readonly visibleRuns = computed(() => {
    const runs = this.orderedRuns();
    return this.showAllRuns() ? runs : runs.slice(0, RUNS_PREVIEW);
  });
  protected readonly hiddenRuns = computed(() => Math.max(0, (this.summary()?.experiences.length ?? 0) - RUNS_PREVIEW));

  /** The run's hours in the year (its total on an older API). */
  protected runYearHours(run: YearExperience): number | null {
    return run.yearHours ?? run.hours;
  }

  /** "Run 1", plus "· de 40 h en total" when the year holds only part of the run's hours. */
  protected runMeta(run: YearExperience): string {
    if (run.yearHours === undefined || run.hours === null || Math.abs(run.yearHours - run.hours) < 0.01) {
      return run.runLabel;
    }
    const total = formatHours(run.hours, ratingLocale(this.translate.currentLang()));
    return `${run.runLabel} · ${this.translate.instant('years.ofTotal', { hours: total })}`;
  }
}
