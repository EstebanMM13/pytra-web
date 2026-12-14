import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { YearStat, YearSummary } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ToastService } from '../../shared/toast/toast.service';
import { CoverTilt } from '../../shared/ui/cover-tilt';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { PytraMark } from '../../shared/ui/pytra-mark';
import { ScrollParallax } from '../../shared/ui/scroll-parallax';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatCard } from '../../shared/ui/stat-card';
import { toastApiError } from '../../shared/utils/api-error';
import { formatRelativeTime } from '../../shared/utils/relative-time';
import { gotyCoverUrl, monthHoursTrend, yearCoverMap, yearHighlight, yearMostPlayed, yearOnline } from './stats-year.logic';

/** Max length of each yearly note text (YearNoteRequestDto.MAX_LENGTH). */
export const NOTE_MAX_LENGTH = 10_000;
const HIGHLIGHT_LIMIT = 3;

type SummaryState = { year: number; data: YearSummary | null; failed: boolean };

/**
 * A year in review, the summary tab with a year picked: the year over its GOTY's cover (with its
 * runs and online split and a highlight), its figures, its GOTY, surprises and disappointments,
 * its top rated and most played games, and the yearly note editor.
 */
@Component({
  selector: 'app-stats-year-review',
  imports: [
    CoverTilt,
    GameCover,
    HoursPipe,
    LucideDynamicIcon,
    PytraMark,
    RatingPipe,
    RatingTonePipe,
    RouterLink,
    ScrollParallax,
    SectionHeader,
    Skeleton,
    StatCard,
    TranslatePipe,
    TranslatePluralPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4 md:gap-6' },
  templateUrl: './stats-year-review.html',
  styleUrls: ['./stats-year.css', '../../shared/ui/cover-tilt.css'],
})
export class StatsYearReview {
  protected readonly icons = ICONS;
  private readonly statsService = inject(StatsService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly runFormLauncher = inject(RunFormLauncher);

  readonly year = input.required<number>();

  protected readonly noteMax = NOTE_MAX_LENGTH;
  protected readonly highlightLimit = HIGHLIGHT_LIMIT;

  private readonly byYear = toSignal(this.statsService.getByYear().pipe(catchError(() => of([] as YearStat[]))), {
    initialValue: [] as YearStat[],
  });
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

  /** Nothing to show for the year. One with only hours (a postgame, a run across years) is not empty. */
  protected readonly emptyYear = computed(() => {
    const s = this.summary();
    return !!s && s.experienceCount === 0 && !s.totalHours && !s.onlineHours;
  });

  protected readonly highlight = computed(() => {
    const summary = this.summary();
    return summary ? yearHighlight(summary, this.byYear()) : null;
  });

  private readonly lang = computed(() => (this.translate.currentLang() === 'en' ? 'en' : 'es'));

  protected readonly mostPlayed = computed(() => yearMostPlayed(this.summary()));
  /** The year's online play (hours, share, games), null without any: the hero's split bar. */
  protected readonly online = computed(() => yearOnline(this.summary()));
  protected readonly mostPlayedMax = computed(() => Math.max(0, ...this.mostPlayed().map((g) => g.totalHours)));

  // Yearly note editor.
  protected readonly noteSummary = signal('');
  protected readonly noteHighlights = signal('');
  private readonly savedNote = signal({ summary: '', highlights: '' });
  protected readonly noteUpdatedAt = signal<string | null>(null);
  protected readonly savingNote = signal(false);
  protected readonly noteDirty = computed(
    () => this.noteSummary() !== this.savedNote().summary || this.noteHighlights() !== this.savedNote().highlights,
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

    effect(() => {
      const year = this.year();
      untracked(() => this.load$.next(year));
    });

    // A run created or edited elsewhere changes the totals.
    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  protected reload(): void {
    this.load$.next(this.year());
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
    if (this.savingNote() || this.noteTooLong()) {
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
