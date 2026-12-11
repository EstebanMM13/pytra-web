import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { YearExperience, YearStat, YearSummary } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { GenreNamePipe } from '../../shared/pipes/genre-name.pipe';
import { HoursPipe, formatHours } from '../../shared/pipes/hours.pipe';
import { ratingLocale } from '../../shared/utils/rating-format';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ToastService } from '../../shared/toast/toast.service';
import { CoverTilt } from '../../shared/ui/cover-tilt';
import { GameCover } from '../../shared/ui/game-cover';
import { MiniBar, MiniBarChart } from '../../shared/ui/mini-bar-chart';
import { PytraMark } from '../../shared/ui/pytra-mark';
import { RunRow } from '../../shared/ui/run-row';
import { ScrollParallax } from '../../shared/ui/scroll-parallax';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatCard, figureFontSize } from '../../shared/ui/stat-card';
import { formatRelativeTime } from '../../shared/utils/relative-time';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { StatsActivity } from '../stats/stats-activity';
import { StatsHabits } from '../stats/stats-habits';
import { StatsRatings } from '../stats/stats-ratings';
import { StatsTabs } from '../stats/stats-tabs';
import { StatsYearPlatforms } from '../stats/stats-year-platforms';
import { YearSelector } from './year-selector';
import { GAMES_LINK, gamesLinkParams, percentFormat } from '../stats/stats.logic';
import { toastApiError } from '../../shared/utils/api-error';
import {
  ROLE_TEXT,
  STATUS_TEXT,
  latestYear,
  gotyCoverUrl,
  monthHourBars,
  monthHoursTrend,
  monthLabels,
  parseYearParam,
  yearCoverMap,
  yearHighlight,
  yearMostPlayed,
  yearOnline,
  sortYearRuns,
  yearRunRole,
  yearTabs,
} from './years.logic';

/** Max length of each yearly note text (YearNoteRequestDto.MAX_LENGTH). */
export const NOTE_MAX_LENGTH = 10_000;
const HIGHLIGHT_LIMIT = 3;
const RUNS_PREVIEW = 10;

/** The parts of a year's page, in `?view=` (the first one without it). */
type YearView = 'best' | 'activity' | 'detail';
const VIEW_OPTIONS: readonly SegmentedOption<YearView>[] = [
  { value: 'best', label: 'years.view.best' },
  { value: 'activity', label: 'years.view.activity' },
  { value: 'detail', label: 'years.view.detail' },
];

type SummaryState = { year: number; data: YearSummary | null; failed: boolean };

/**
 * Yearly summary (`/years/:year?view=`), the stats area's years tab and the only place with figures
 * of a single year: its best (figures, GOTY, rankings, note), its activity (hours per month, diary
 * calendar) and its detail (every run, sagas, genres, platforms, habits, ratings). The picked part
 * stays when changing years. `/years` redirects to the most recent year with data,
 * or shows an empty state when there is none.
 */
@Component({
  selector: 'app-years',
  imports: [
    CoverTilt,
    GameCover,
    Navbar,
    RouterLink,
    TranslatePipe,
    TranslatePluralPipe,
    HoursPipe,
    GenreNamePipe,
    RatingPipe,
    RatingTonePipe,
    StatCard,
    SectionHeader,
    MiniBarChart,
    PytraMark,
    RunRow,
    ScrollParallax,
    Skeleton,
    LucideDynamicIcon,
    YearSelector,
    Segmented,
    StatsActivity,
    StatsHabits,
    StatsRatings,
    StatsTabs,
    StatsYearPlatforms,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './years.html',
  styleUrls: ['./years.css', '../../shared/ui/cover-tilt.css'],
})
export class Years {
  protected readonly icons = ICONS;

  private readonly statsService = inject(StatsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly runFormLauncher = inject(RunFormLauncher);

  protected readonly noteMax = NOTE_MAX_LENGTH;
  protected readonly statusText = STATUS_TEXT;
  protected readonly roleText = ROLE_TEXT;
  protected readonly runRole = yearRunRole;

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
  protected readonly highlightLimit = HIGHLIGHT_LIMIT;

  /** Years with data (most recent first); null while loading. */
  protected readonly years = signal<number[] | null>(null);
  private readonly byYear = signal<YearStat[]>([]);
  /** Year in the URL; null on `/years`. */
  protected readonly year = signal<number | null>(null);
  private readonly state = signal<SummaryState | null>(null);

  protected readonly summary = computed(() => {
    const state = this.state();
    return state && state.year === this.year() ? state.data : null;
  });
  protected readonly failed = computed(() => {
    const state = this.state();
    return !!state && state.year === this.year() && state.failed;
  });
  protected readonly gotyCover = computed(() => gotyCoverUrl(this.summary()));
  /** Covers by game id, for the rankings whose rows carry none. */
  private readonly covers = computed(() => yearCoverMap(this.summary()));
  /** Monthly hours for the hours card's sparkline. */
  protected readonly hoursTrend = computed(() => monthHoursTrend(this.summary()?.months ?? []));
  protected readonly noYears = computed(() => this.year() === null && this.years()?.length === 0);

  protected readonly viewOptions = VIEW_OPTIONS;
  /** Font size that keeps a figure on one line within its cell (see StatCard). */
  protected readonly figureSize = figureFontSize;
  protected readonly view = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => VIEW_OPTIONS.find((option) => option.value === params.get('view'))?.value ?? VIEW_OPTIONS[0].value),
    ),
    { initialValue: VIEW_OPTIONS[0].value },
  );

  /** Changes the part on screen, replacing the history entry (the back button leaves the page). */
  protected setView(view: YearView): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === VIEW_OPTIONS[0].value ? null : view },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Nothing to show for the year. One with only hours (a postgame, a run across years) is not empty. */
  protected readonly emptyYear = computed(() => {
    const s = this.summary();
    return !!s && s.experienceCount === 0 && !s.totalHours && !s.onlineHours;
  });

  protected readonly tabs = computed(() => yearTabs(this.years() ?? [], this.year()));

  protected readonly highlight = computed(() => {
    const summary = this.summary();
    return summary ? yearHighlight(summary, this.byYear()) : null;
  });

  private readonly lang = computed(() => (this.translate.currentLang() === 'en' ? 'en' : 'es'));

  protected readonly monthBars = computed<MiniBar[]>(() => {
    return monthHourBars(this.summary()?.months ?? [], monthLabels(this.lang(), 'short'));
  });
  protected readonly monthBarsMobile = computed<MiniBar[]>(() => {
    const initials = monthLabels(this.lang(), 'initial');
    return this.monthBars().map((bar, i) => ({ ...bar, label: initials[i] ?? bar.label }));
  });
  protected readonly hasMonthHours = computed(() => this.monthBars().some((b) => b.value > 0));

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
  /** Runs of the year that replay a game, in the order they were played. */
  protected readonly replays = computed(() => this.orderedRuns().filter((run) => run.replay));
  protected readonly hiddenRuns = computed(() =>
    Math.max(0, (this.summary()?.experiences.length ?? 0) - RUNS_PREVIEW),
  );

  protected readonly mostPlayed = computed(() => yearMostPlayed(this.summary()));
  /** The year's online play (hours, share, games), null without any. */
  protected readonly online = computed(() => yearOnline(this.summary()));
  private readonly percent = computed(() => percentFormat(ratingLocale(this.lang())));
  protected formatPercent(share: number): string {
    return this.percent()(share);
  }

  protected readonly gamesLink = GAMES_LINK;
  /** The library filtered by a genre played in the year, most hours first (as the genres page links it). */
  protected genreLinkParams(genreId: number, year: number) {
    return gamesLinkParams({ genre: genreId, year, sort: 'hours' });
  }

  protected readonly mostPlayedMax = computed(() => Math.max(0, ...this.mostPlayed().map((g) => g.totalHours)));

  // Yearly note editor.
  protected readonly noteSummary = signal('');
  protected readonly noteHighlights = signal('');
  private readonly savedNote = signal({ summary: '', highlights: '' });
  protected readonly noteUpdatedAt = signal<string | null>(null);
  protected readonly savingNote = signal(false);
  protected readonly noteDirty = computed(
    () =>
      this.noteSummary() !== this.savedNote().summary || this.noteHighlights() !== this.savedNote().highlights,
  );
  protected readonly noteTooLong = computed(
    () => this.noteSummary().length > NOTE_MAX_LENGTH || this.noteHighlights().length > NOTE_MAX_LENGTH,
  );
  protected readonly noteSavedAgo = computed(() => formatRelativeTime(this.noteUpdatedAt(), this.lang()));

  private readonly load$ = new Subject<number>();

  constructor() {
    this.load$
      .pipe(
        switchMap((year) =>
          this.statsService.getYearSummary(year).pipe(
            map((data): SummaryState => ({ year, data, failed: false })),
            catchError(() => of<SummaryState>({ year, data: null, failed: true })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        const refresh = this.state()?.year === state.year && !!this.state()?.data;
        this.state.set(state);
        // Keep unsaved note edits when the same year is refreshed (e.g. after saving a run).
        if (state.data && !(refresh && this.noteDirty())) {
          this.resetNote(state.data);
        }
      });

    this.statsService
      .getYears()
      .pipe(catchError(() => of([] as number[])))
      .subscribe((years) => {
        this.years.set(years);
        this.redirectToLatest();
      });
    this.statsService
      .getByYear()
      .pipe(catchError(() => of([] as YearStat[])))
      .subscribe((stats) => this.byYear.set(stats));

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const raw = params.get('year');
      const year = parseYearParam(raw);
      if (raw !== null && year === null) {
        this.router.navigate(['/years'], { replaceUrl: true });
        return;
      }
      this.year.set(year);
      this.showAllRuns.set(false);
      if (year !== null) {
        this.load$.next(year);
      } else {
        this.redirectToLatest();
      }
    });

    // A run created or edited elsewhere changes the totals.
    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  /** Phone year selector: same navigation as the desktop tabs. */
  protected goToYear(year: number): void {
    void this.router.navigate(['/years', year], { queryParamsHandling: 'preserve' });
  }

  /** `/years` lands on the most recent year with data. */
  private redirectToLatest(): void {
    const latest = latestYear(this.years() ?? []);
    // The URL, not `year()`: a cached years list answers synchronously, before the paramMap
    // subscription below has set `year()`, and would send `/years/2024` to the latest year.
    if (this.route.snapshot.paramMap.get('year') === null && latest !== null) {
      this.router.navigate(['/years', latest], { replaceUrl: true, queryParamsHandling: 'preserve' });
    }
  }

  protected reload(): void {
    const year = this.year();
    if (year !== null) {
      this.load$.next(year);
    }
  }

  protected newRun(): void {
    this.runFormLauncher.openNewRun();
  }

  protected coverOf(gameId: number): string | null {
    return this.covers().get(gameId) ?? null;
  }

  protected barWidth(hours: number): number {
    const max = this.mostPlayedMax();
    return max > 0 ? (hours / max) * 100 : 0;
  }

  private resetNote(summary: YearSummary): void {
    const saved = { summary: summary.note.summary ?? '', highlights: summary.note.highlights ?? '' };
    this.savedNote.set(saved);
    this.noteSummary.set(saved.summary);
    this.noteHighlights.set(saved.highlights);
    this.noteUpdatedAt.set(summary.note.updatedAt);
  }

  protected saveNote(): void {
    const year = this.year();
    if (year === null || this.savingNote() || this.noteTooLong()) {
      return;
    }
    const request = {
      summary: this.noteSummary().trim() || null,
      highlights: this.noteHighlights().trim() || null,
    };
    this.savingNote.set(true);
    this.statsService.saveYearNote(year, request).subscribe({
      next: (note) => {
        this.savingNote.set(false);
        this.toast.success(this.translate.instant('years.note.saved'));
        // The user may have switched years meanwhile: never put this note in another year's editor.
        if (year !== this.year()) {
          return;
        }
        const saved = { summary: note.summary ?? '', highlights: note.highlights ?? '' };
        this.savedNote.set(saved);
        this.noteSummary.set(saved.summary);
        this.noteHighlights.set(saved.highlights);
        this.noteUpdatedAt.set(note.updatedAt);
      },
      error: (err: unknown) => {
        this.savingNote.set(false);
        toastApiError(this.toast, this.translate, err, 'years.note.saveError');
      },
    });
  }

  protected formatCount(value: number): string {
    return value.toLocaleString(this.lang() === 'en' ? 'en-US' : 'es-ES');
  }
}
