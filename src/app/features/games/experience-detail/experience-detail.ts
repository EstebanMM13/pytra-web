import { ChangeDetectionStrategy, Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Experience, ExperiencePatch } from '../../../core/models/experience.model';
import { Game } from '../../../core/models/game.model';
import { DemoModeService } from '../../../core/services/demo-mode.service';
import { ExperienceService } from '../../../core/services/experience.service';
import { GameService } from '../../../core/services/game.service';
import { PreferencesService } from '../../../core/services/preferences.service';
import { RunFormLauncher } from '../../../core/services/run-form-launcher.service';
import { StatsService } from '../../../core/services/stats.service';
import { Navbar } from '../../../shared/navbar/navbar';
import { HoursPipe, formatHours } from '../../../shared/pipes/hours.pipe';
import { ratingLocale } from '../../../shared/utils/rating-format';
import { RatingPipe } from '../../../shared/pipes/rating.pipe';
import { PlatformLabel } from '../../../shared/ui/platform-label';
import { RatingTonePipe } from '../../../shared/pipes/rating-tone.pipe';
import { ToastService } from '../../../shared/toast/toast.service';
import { SectionHeader } from '../../../shared/ui/section-header';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StatusPill } from '../../../shared/ui/status-pill';
import { translatePlural } from '../../../shared/utils/plural';
import { RunSpan, formatDayMonthYear, splitLines, todayIso } from '../../../shared/utils/run-dates';
import { toastApiError } from '../../../shared/utils/api-error';
import { HoursInput } from '../../../shared/ui/hours-input';
import { ratingInputParams } from '../../../shared/utils/rating-scale';
import { HOUR_STEPS, InlineField, bumpHoursDraft, inlineDraft, parseInlineEdit } from './inline-edit.logic';
import { TimelinePointKey, runTimeline } from './run-timeline.logic';
import { GameDiaryDays } from '../game-detail/game-diary-days';

/** `/stats/top-rated` caps `limit` at 50 server-side. */
const RANK_WINDOW = 50;

/**
 * Position of `rating` among the user's ratings (1 = best; ties share a position), from the
 * best-first `topRatings` window. Null when the window is full and does not reach `rating`.
 */
export function ratingRank(rating: number, topRatings: readonly number[], windowSize = RANK_WINDOW): number | null {
  const better = topRatings.filter((r) => r > rating).length;
  const complete = topRatings.length < windowSize;
  return complete || better < topRatings.length ? better + 1 : null;
}

@Component({
  selector: 'app-experience-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    Navbar,
    HoursPipe,
    HoursInput,
    RatingPipe,
    RatingTonePipe,
    PlatformLabel,
    SectionHeader,
    Skeleton,
    StatusPill,
    LucideDynamicIcon,
    GameDiaryDays,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './experience-detail.html',
  styleUrls: ['./experience-detail.css', '../../../shared/ui/platinum-glow.css'],
})
export class ExperienceDetail {
  protected readonly icons = ICONS;
  /** Hours tile: the hours at figure size, the minutes smaller beside them. */
  protected readonly hoursFigure = splitHoursFigure;
  protected readonly hoursFontSize = hoursFontSize;
  /** The rating figure also shares its line with the "/ 10" scale. */
  protected readonly ratingFigureSize = (value: string | number): string => ratingFontSize(String(value));

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly experienceService = inject(ExperienceService);
  private readonly gameService = inject(GameService);
  private readonly statsService = inject(StatsService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly demo = inject(DemoModeService);
  private readonly injector = inject(Injector);
  protected readonly preferences = inject(PreferencesService);

  readonly gameId = signal(0);
  private readonly experienceId = signal(0);

  readonly experience = signal<Experience | null>(null);
  readonly game = signal<Game | null>(null);
  readonly loadError = signal(false);
  readonly deleting = signal(false);
  /** Best ratings first, as returned by `/stats/top-rated`; `null` until loaded or on failure. */
  private readonly topRatings = signal<number[] | null>(null);

  // --- Inline edit of the hours and the rating (tap the figure, Enter/blur saves, Esc cancels) ---
  /** Figure being edited inline, if any. */
  readonly editing = signal<InlineField | null>(null);
  /** Raw text of the inline input ("12,5"). */
  readonly draft = signal('');
  readonly draftInvalid = signal(false);
  /** An inline change is on its way: the figures stay read-only until it settles. */
  readonly inlineSaving = signal(false);
  /** Polite announcement for screen readers once an inline change is saved. */
  protected readonly inlineStatus = signal('');
  protected readonly hourSteps = HOUR_STEPS;

  protected readonly pros = computed(() => splitLines(this.experience()?.pros));
  protected readonly cons = computed(() => splitLines(this.experience()?.cons));

  protected readonly rank = computed(() => {
    const rating = this.experience()?.rating;
    const top = this.topRatings();
    return rating === null || rating === undefined || top === null ? null : ratingRank(rating, top);
  });

  protected readonly runTimeline = computed(() => {
    const e = this.experience();
    return e ? runTimeline(e, todayIso()) : { points: [], gaps: [], total: null };
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.load(Number(params.get('gameId')), Number(params.get('id')));
    });

    this.statsService.getTopRated(RANK_WINDOW).subscribe({
      next: (top) => this.topRatings.set(top.map((t) => t.rating)),
      error: () => {},
    });

    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(({ experience }) => {
      if (experience.id === this.experienceId()) {
        this.experience.set(experience);
        // The rating may have changed: refresh the ranking window.
        this.refreshTopRatings();
      }
    });
  }

  private refreshTopRatings(): void {
    this.statsService.getTopRated(RANK_WINDOW).subscribe({
      next: (top) => this.topRatings.set(top.map((t) => t.rating)),
      error: () => this.topRatings.set(null),
    });
  }

  private load(gameId: number, experienceId: number): void {
    this.gameId.set(gameId);
    this.experienceId.set(experienceId);
    this.experience.set(null);
    this.loadError.set(false);
    this.editing.set(null);

    // Ignore late answers for a run/game the user already navigated away from.
    this.experienceService.findById(experienceId).subscribe({
      next: (experience) => {
        if (experienceId === this.experienceId()) this.experience.set(experience);
      },
      error: () => {
        if (experienceId === this.experienceId()) this.loadError.set(true);
      },
    });
    if (this.game()?.id !== gameId) {
      // Seeded from the cached library list when available (instant hero), then refreshed.
      this.game.set(this.gameService.cachedById(gameId));
      this.gameService.findById(gameId).subscribe({
        next: (game) => {
          if (gameId === this.gameId()) this.game.set(game);
        },
        error: () => {},
      });
    }
  }

  protected date(value: string | null): string {
    return formatDayMonthYear(value);
  }

  /** "1 mes y 8 días", "3 meses", "12 días"; a dash when a date is missing. */
  protected spanLabel(span: RunSpan | null): string {
    if (!span) {
      return '—';
    }
    const months = translatePlural(this.translate, 'run.months', span.months);
    const days = translatePlural(this.translate, 'run.days', span.days);
    if (span.months > 0 && span.days > 0) {
      return this.translate.instant('run.monthsAndDays', { months, days });
    }
    return span.months > 0 ? months : days;
  }

  protected timelineLabel(key: TimelinePointKey): string {
    return { start: 'run.start', credits: 'run.credits', abandoned: 'run.abandonedAt', tried: 'run.triedAt', postgame: 'run.postgameEnd' }[key];
  }

  /** Scale bound and examples for the inline rating placeholder, labels and error. */
  protected ratingParams(): ReturnType<typeof ratingInputParams> {
    return ratingInputParams(this.preferences.ratingScale(), this.preferences.ratingPrecision(), this.lang());
  }

  private lang(): string {
    return this.translate.currentLang() === 'en' ? 'en' : 'es';
  }

  /** "30 min" / "1 h", for the quick hour steps. */
  protected stepLabel(step: number): string {
    return formatHours(step, ratingLocale(this.lang()));
  }

  protected startEdit(field: InlineField): void {
    const experience = this.experience();
    if (!experience || this.inlineSaving()) {
      return;
    }
    this.draft.set(inlineDraft(field, experience, this.lang(), this.preferences.ratingScale()));
    this.draftInvalid.set(false);
    this.inlineStatus.set('');
    this.editing.set(field);
    afterNextRender(
      () => {
        const input = document.getElementById(`run-inline-${field}`) as HTMLInputElement | null;
        input?.focus();
        input?.select();
      },
      { injector: this.injector },
    );
  }

  protected onDraftInput(value: string): void {
    this.draft.set(value);
    this.draftInvalid.set(false);
  }

  protected bumpHours(step: number): void {
    this.draft.set(bumpHoursDraft(this.draft(), this.experience()?.hours ?? null, step, this.lang()));
    this.draftInvalid.set(false);
  }

  protected cancelEdit(): void {
    const field = this.editing();
    if (field) {
      this.closeEditor(field, true);
    }
  }

  /** Focus left the inline editor (its input and quick buttons): save, or drop an invalid value. */
  protected onEditorFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as HTMLElement).contains(next)) {
      return;
    }
    this.commitEdit(true);
  }

  /**
   * Saves the typed value. Invalid text keeps the editor open with its error (Enter) or is dropped
   * (focus left). The figure updates at once and rolls back with an error toast if the save fails.
   */
  protected commitEdit(fromBlur = false): void {
    const field = this.editing();
    const experience = this.experience();
    if (!field || !experience) {
      return;
    }
    const result = parseInlineEdit(
      field,
      this.draft(),
      experience,
      this.preferences.ratingPrecision(),
      this.preferences.ratingScale(),
    );
    if (result.kind === 'invalid' && !fromBlur) {
      this.draftInvalid.set(true);
      return;
    }
    this.closeEditor(field, !fromBlur);
    if (result.kind === 'change' && !this.demo.blockWrite()) {
      this.saveInline(experience, result.patch);
    }
  }

  private closeEditor(field: InlineField, restoreFocus: boolean): void {
    this.editing.set(null);
    this.draftInvalid.set(false);
    if (restoreFocus) {
      afterNextRender(() => document.getElementById(`run-inline-${field}-trigger`)?.focus(), {
        injector: this.injector,
      });
    }
  }

  private saveInline(previous: Experience, patch: ExperiencePatch): void {
    const id = previous.id;
    this.inlineSaving.set(true);
    this.experience.set({ ...previous, ...patch });
    this.experienceService.patch(id, patch).subscribe({
      next: (saved) => {
        this.inlineSaving.set(false);
        if (id !== this.experienceId()) return;
        this.experience.set(saved);
        this.inlineStatus.set(this.translate.instant('run.inlineSaved'));
        if ('rating' in patch) {
          this.refreshTopRatings();
        }
      },
      error: (err: unknown) => {
        this.inlineSaving.set(false);
        if (id === this.experienceId()) this.experience.set(previous);
        toastApiError(this.toast, this.translate, err, 'run.inlineSaveError');
      },
    });
  }

  protected edit(): void {
    const experience = this.experience();
    if (experience) {
      this.runFormLauncher.openEditRun(experience);
    }
  }

  protected remove(): void {
    const experience = this.experience();
    if (!experience || this.deleting() || !confirm(this.translate.instant('run.deleteConfirm'))) {
      return;
    }
    this.deleting.set(true);
    this.experienceService.delete(experience.id).subscribe({
      next: () => {
        this.toast.success(this.translate.instant('run.deleted'));
        this.router.navigate(['/games', this.gameId()]);
      },
      error: (err: unknown) => {
        this.deleting.set(false);
        toastApiError(this.toast, this.translate, err, 'run.deleteError');
      },
    });
  }
}

/**
 * Rating figure size: the card's `--fig-max`, shrunk so the figure, the "/ 10" and (from md) the
 * pencil fit the line; `--rating-reserve` is the width they keep (smaller on phones, where the
 * pencil sits in the card's corner).
 */
export function ratingFontSize(text: string): string {
  const ems = Math.round(Math.max(1, Array.from(text).length) * 0.62 * 100) / 100;
  return `min(var(--fig-max), calc((100cqi - var(--rating-reserve)) / ${ems}))`;
}

/** An hour count split for the hours tile: "32 h 29 min" -> "32 h" + "29 min" (minutes drawn smaller). */
export function splitHoursFigure(text: string): { main: string; rest: string | null } {
  const match = /^(.+? h) (.+)$/.exec(text);
  return match ? { main: match[1], rest: match[2] } : { main: text, rest: null };
}

/** Approximate width of the smaller minutes text plus its gap, in px (16-18 px semibold). */
const HOURS_REST_PX_PER_CHAR = 10;

/**
 * Hours figure size: the card's `--fig-max`, shrunk so the hours, the minutes beside them and (from
 * md) the pencil fit the line; `--hours-reserve` is the pencil's width on each breakpoint.
 */
export function hoursFontSize(figure: { main: string; rest: string | null }): string {
  const ems = Math.round(Math.max(1, Array.from(figure.main).length) * 0.62 * 100) / 100;
  const rest = figure.rest ? Array.from(figure.rest).length * HOURS_REST_PX_PER_CHAR + 6 : 0;
  return `min(var(--fig-max), calc((100cqi - var(--hours-reserve) - ${rest}px) / ${ems}))`;
}
