import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, of } from 'rxjs';
import { ActivityStats, GameRankings, InProgressExperience, StatsSummary, YearStat } from '../../core/models/stats.model';
import { DiaryDay } from '../../core/models/diary.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { DiaryService } from '../../core/services/diary.service';
import { PsnService } from '../../core/services/psn.service';
import { SteamService } from '../../core/services/steam.service';
import { PENDING_BANNER_KEYS, pendingSummary } from '../games/library.logic';
import { UserService } from '../../core/services/user.service';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { Navbar } from '../../shared/navbar/navbar';
import { HoursPipe, formatHours } from '../../shared/pipes/hours.pipe';
import { ratingLocale } from '../../shared/utils/rating-format';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { translatePlural } from '../../shared/utils/plural';
import { GameCover } from '../../shared/ui/game-cover';
import { RunRow } from '../../shared/ui/run-row';
import { SectionHeader } from '../../shared/ui/section-header';
import { PytraMark } from '../../shared/ui/pytra-mark';
import { Skeleton } from '../../shared/ui/skeleton';
import { formatDayMonthYear, todayIso } from '../../shared/utils/run-dates';
import { Game } from '../../core/models/game.model';
import { platformDisplayName } from '../../shared/ui/platform-label';
import { Saga } from '../../core/models/saga.model';
import { GameService } from '../../core/services/game.service';
import { SagaService } from '../../core/services/saga.service';
import { AchievementBadge } from '../../shared/achievements/achievement-badge';
import { applyStoredUnlocks, computeAchievements } from '../../shared/achievements/achievements';
import { AchievementService } from '../../core/services/achievement.service';
import { UnlockedAchievement } from '../../core/models/achievement.model';
import { weekdayLabels } from '../diary/diary.logic';
import { coverMap } from '../stats/stats.logic';
import { longestWaiting } from '../stats/stats-games.logic';
import {
  LIBRARY_LINKS,
  contextLine,
  daysSince,
  nextAchievement,
  shortList,
  weekSummary,
  yearProgress,
} from './dashboard.logic';

/** Games shown in "Waiting in your list". */
const WAITING_SIZE = 3;

/** Sections that show an inline error (with retry) when their request fails. */
type DashboardSection = 'playing' | 'week' | 'year' | 'achievements';

/** Today's diary day: loading, logged (the day) or not logged yet (also when it fails). */
type TodayDiary = 'loading' | DiaryDay | null;

/**
 * Home: today and what comes next. Whether today is logged, the runs in progress (log a session in two
 * taps), this week and this year, the next achievement and the backlog. The totals live in Stats; only
 * "Your {year}" links there.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    Navbar,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    TranslatePluralPipe,
    HoursPipe,
    SectionHeader,
    RunRow,
    GameCover,
    Skeleton,
    LucideDynamicIcon,
    AchievementBadge,
    PytraMark,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly icons = ICONS;
  protected readonly libraryLinks = LIBRARY_LINKS;
  protected readonly todayDate = todayIso();
  protected readonly currentYear = new Date().getFullYear();
  /** Today's diary day, opened by the diary card. */
  protected readonly diaryToday = { date: this.todayDate };

  protected readonly installPrompt = inject(InstallPromptService);
  private readonly statsService = inject(StatsService);
  private readonly diaryService = inject(DiaryService);
  private readonly steamService = inject(SteamService);
  private readonly psnService = inject(PsnService);
  private readonly translate = inject(TranslateService);
  private readonly runFormLauncher = inject(RunFormLauncher);
  private readonly gameService = inject(GameService);
  private readonly sagaService = inject(SagaService);
  private readonly achievementService = inject(AchievementService);
  protected readonly displayName = inject(UserService).displayName;

  protected readonly onboardingIcons = { steam: ICONS.import, addGame: ICONS.plus, runs: ICONS.play };

  /** Only for the achievements and the empty-library check: its totals are not shown here. */
  readonly summary = signal<StatsSummary | null>(null);
  protected readonly failedSections = signal<ReadonlySet<DashboardSection>>(new Set());
  readonly byYear = signal<YearStat[] | null>(null);
  readonly activity = signal<ActivityStats | null>(null);
  /** Backlog games, oldest first (`longestPending` of the all-time rankings); empty when unavailable. */
  private readonly rankings = signal<GameRankings | null>(null);
  readonly todayDiary = signal<TodayDiary>('loading');
  private readonly steamPending = signal<readonly Game[]>([]);
  private readonly psnPending = signal<readonly Game[]>([]);
  /** Steam and PSN games waiting for review, together, and the copy naming their source. */
  protected readonly pending = computed(() => pendingSummary(this.steamPending(), this.psnPending()));
  protected readonly pendingBannerKey = computed(() => PENDING_BANNER_KEYS[this.pending().source]);
  /** Library and sagas, for achievements and covers; `null` while loading. */
  readonly games = signal<Game[] | null>(null);
  readonly sagas = signal<Saga[] | null>(null);
  /** Unlocks the API keeps (they never lock again); `null` while loading, empty when unavailable. */
  private readonly storedAchievements = signal<UnlockedAchievement[] | null>(null);
  /** Ids the API stored during this visit ("New: …"). */
  protected readonly justUnlocked = signal<readonly string[]>([]);

  /** Runs with status EN_CURSO (`/stats/in-progress`); `null` while loading. */
  readonly playing = signal<InProgressExperience[] | null>(null);

  private readonly locale = computed(() => ratingLocale(this.translate.currentLang()));

  protected readonly today = computed(() => {
    const locale = this.translate.currentLang() === 'en' ? 'en-US' : 'es-ES';
    const text = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  /** This year's hours against the best earlier year; null while loading. */
  protected readonly year = computed(() => {
    const years = this.byYear();
    return years === null ? null : yearProgress(years, this.currentYear);
  });

  /** "5 runs in progress · 394 h in 2026": the parts the data has, null without either (or while loading). */
  protected readonly context = computed(() => {
    const playing = this.playing();
    const year = this.year();
    if (playing === null || year === null) return null;
    const line = contextLine(playing.length, year.hours);
    if (!line) return null;
    this.translate.currentLang();
    const parts: string[] = [];
    if (line.playing !== null) parts.push(translatePlural(this.translate, 'dashboard.context.playing', line.playing));
    if (line.hours !== null) {
      parts.push(
        this.translate.instant('dashboard.context.hours', {
          hours: formatHours(line.hours, this.locale()),
          year: this.currentYear,
        }) as string,
      );
    }
    return parts.join(' · ');
  });

  /** Today's diary card when logged: its hours and up to two game names ("+N" for the rest). */
  protected readonly todayLogged = computed(() => {
    const day = this.todayDiary();
    if (day === 'loading' || day === null) return null;
    const names = day.games.map((g) => g.gameName ?? '').filter(Boolean);
    return { hours: formatHours(day.totalHours, this.locale()), ...shortList(names) };
  });

  /** "Your week": Monday-first bars with their share of the busiest day; null while loading. */
  protected readonly week = computed(() => {
    const activity = this.activity();
    if (activity === null) return null;
    const summary = weekSummary(activity.days, new Date());
    const max = Math.max(0, ...summary.days.map((d) => d.hours));
    const labels = weekdayLabels(this.locale());
    return {
      ...summary,
      totalText: formatHours(summary.total, this.locale()),
      previousText: formatHours(summary.previousTotal, this.locale()),
      bars: summary.days.map((d, i) => ({
        ...d,
        label: labels[i],
        percent: max > 0 ? (d.hours / max) * 100 : 0,
        title: `${labels[i]} · ${formatHours(d.hours, this.locale())}`,
        today: d.date === this.todayDate,
      })),
      currentStreak: activity.currentStreak.length,
      longestStreak: activity.longestStreak.length,
    };
  });

  /** Computed achievements merged with the stored unlocks; `null` until games, sagas and summary load. */
  private readonly achievements = computed(() => {
    const games = this.games();
    const sagas = this.sagas();
    const summary = this.summary();
    if (!games || !sagas || !summary) return null;
    return applyStoredUnlocks(computeAchievements({ games, sagas, summary, years: this.byYear() }), this.storedAchievements() ?? []);
  });

  /** The closest locked achievement, what it still needs and the unlocked count; null until they load. */
  protected readonly next = computed(() => {
    const list = this.achievements();
    if (!list) return null;
    const next = nextAchievement(list);
    this.translate.currentLang();
    let left: string | null = null;
    if (next.left) {
      left =
        next.left.unit === 'hours'
          ? (this.translate.instant('dashboard.nextAchievement.left.hours', { hours: formatHours(next.left.count, this.locale()) }) as string)
          : translatePlural(this.translate, `dashboard.nextAchievement.left.${next.left.unit}`, next.left.count);
    }
    return { ...next, leftText: left };
  });

  /** Achievements unlocked during this visit, for "New: …". */
  protected readonly newAchievements = computed(() => {
    const ids = new Set(this.justUnlocked());
    return (this.achievements() ?? []).filter((a) => ids.has(a.id));
  });

  /** The backlog games waiting longest, with their covers; empty while loading or when unavailable. */
  protected readonly waiting = computed(() => {
    const pending = this.rankings()?.longestPending ?? [];
    const covers = coverMap(this.games() ?? []);
    return longestWaiting(pending, new Date(), WAITING_SIZE).map((g) => ({
      ...g,
      coverUrl: covers.get(g.gameId) ?? null,
      since: formatDayMonthYear(g.pendingSince.slice(0, 10)),
    }));
  });

  /** New account (no games yet): show the onboarding card instead of everything else. */
  protected readonly isEmptyLibrary = computed(() => this.summary()?.totalGames === 0);

  constructor() {
    this.load();
    // A run created/edited from the form changes "Playing now", the week and the year.
    this.runFormLauncher.saved$.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    // Saves the unlocks computed here that are not stored yet (once; a failure retries on a later load).
    effect(() => {
      const list = this.achievements();
      const stored = this.storedAchievements();
      if (!list || !stored) return;
      untracked(() =>
        this.achievementService.recordNew(list, stored).subscribe((saved) => {
          const before = new Set(stored.map((s) => s.id));
          const fresh = saved.map((s) => s.id).filter((id) => !before.has(id));
          if (fresh.length) this.justUnlocked.update((ids) => [...new Set([...ids, ...fresh])]);
          this.storedAchievements.set(saved);
        }),
      );
    });
  }

  private load(): void {
    this.failedSections.set(new Set());
    this.orEmpty('playing', this.statsService.getInProgress()).subscribe((runs) => this.playing.set(runs));
    this.statsService.getSummary().subscribe({
      next: (s) => this.summary.set(s),
      error: () => this.markFailed('achievements'),
    });
    this.orEmpty('year', this.statsService.getByYear()).subscribe((s) => this.byYear.set(s));
    this.statsService.getRecentActivity().subscribe({
      next: (a) => this.activity.set(a),
      error: () => this.markFailed('week'),
    });
    // The backlog card is an extra: on failure it simply does not show.
    this.statsService
      .getGameRankings()
      .pipe(catchError(() => of(null)))
      .subscribe((r) => this.rankings.set(r));
    // A day without entry answers 404; any failure shows the "not logged" card.
    this.diaryService
      .findDay(this.todayDate)
      .pipe(catchError(() => of(null)))
      .subscribe((day) => this.todayDiary.set(day && day.games.length > 0 ? day : null));
    this.gameService
      .findAll()
      .pipe(catchError(() => of(null)))
      .subscribe((games) => this.games.set(games));
    this.sagaService
      .findAll()
      .pipe(catchError(() => of(null)))
      .subscribe((sagas) => this.sagas.set(sagas));
    this.achievementService
      .getUnlocked()
      .pipe(catchError(() => of([])))
      .subscribe((stored) => this.storedAchievements.set(stored));
    // Not linked / not configured answers with an error: simply hide the notice (no inline error).
    this.steamService
      .getPending()
      .pipe(catchError(() => of([])))
      .subscribe((games) => this.steamPending.set(games));
    this.psnService
      .getPending()
      .pipe(catchError(() => of([])))
      .subscribe((games) => this.psnPending.set(games));
  }

  /** Retry after a failure: back to skeletons, then reload everything. */
  protected retry(): void {
    this.summary.set(null);
    this.playing.set(null);
    this.byYear.set(null);
    this.activity.set(null);
    this.todayDiary.set('loading');
    this.load();
  }

  protected failed(section: DashboardSection): boolean {
    return this.failedSections().has(section);
  }

  private markFailed(section: DashboardSection): void {
    this.failedSections.update((set) => new Set(set).add(section));
  }

  /** A failed list degrades to empty (the page still renders) and flags its section. */
  private orEmpty<T>(section: DashboardSection, source: Observable<T[]>): Observable<T[]> {
    return source.pipe(
      catchError(() => {
        this.markFailed(section);
        return of([] as T[]);
      }),
    );
  }

  /** The diary link that logs a session of `gameId` today: its line ready in the day editor. */
  protected logSession(gameId: number): { date: string; game: number } {
    return { date: this.todayDate, game: gameId };
  }

  protected playingMeta(run: InProgressExperience): string {
    const parts = [run.runLabel, platformDisplayName(run.platformName, this.translate)];
    if (run.startDate) {
      parts.push(this.translate.instant('common.since', { date: formatDayMonthYear(run.startDate) }) as string);
    }
    return parts.join(' · ');
  }

  /** Days since the run started ("Hoy", "1 día", "N días"); null without a start date. */
  protected daysPlaying(run: InProgressExperience): string | null {
    if (!run.startDate) {
      return null;
    }
    const days = daysSince(run.startDate, new Date());
    if (days === 0) {
      return this.translate.instant('dashboard.playingToday') as string;
    }
    return translatePlural(this.translate, 'dashboard.playingDays', days);
  }

  protected newRun(): void {
    this.runFormLauncher.openNewRun();
  }
}
