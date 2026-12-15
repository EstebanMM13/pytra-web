import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { EMPTY, NEVER, Observable, of, throwError } from 'rxjs';
import { DiaryDay } from '../../core/models/diary.model';
import { Game } from '../../core/models/game.model';
import { ActivityStats, GameRankings, InProgressExperience, StatsSummary, YearStat } from '../../core/models/stats.model';
import { UnlockedAchievement } from '../../core/models/achievement.model';
import { AchievementService } from '../../core/services/achievement.service';
import { DiaryService } from '../../core/services/diary.service';
import { GameService } from '../../core/services/game.service';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { PsnService } from '../../core/services/psn.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { SagaService } from '../../core/services/saga.service';
import { StatsService } from '../../core/services/stats.service';
import { SteamService } from '../../core/services/steam.service';
import { UserService } from '../../core/services/user.service';
import { Navbar } from '../../shared/navbar/navbar';
import { todayIso } from '../../shared/utils/run-dates';
import { Dashboard } from './dashboard';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const TODAY = todayIso();
const YEAR = new Date().getFullYear();

const summary = (totalGames = 12): StatsSummary => ({
  totalGames,
  totalSagas: 0,
  totalExperiences: 3,
  totalSingleplayerHours: 100,
  totalOnlineHours: 0,
  totalPlatinums: 0,
  totalFullCompletions: 0,
  averageRating: null,
  replayCount: 0,
  completedCount: 0,
  abandonedCount: 0,
  inProgressCount: 2,
});

const run = (experienceId: number, gameId: number, gameName: string): InProgressExperience =>
  ({
    experienceId,
    gameId,
    gameName,
    coverImageUrl: null,
    runLabel: 'Run 1',
    platform: 'PC',
    platformId: 1,
    platformName: 'PC',
    platformColor: null,
    startDate: '2026-10-10',
  }) as InProgressExperience;

const games = [
  { id: 1, name: 'Resident Evil 2', experienceCount: 1, totalHours: 30, category: 'SINGLEPLAYER', coverImageUrl: null },
  { id: 2, name: 'Hades II', experienceCount: 1, totalHours: 10, category: 'SINGLEPLAYER', coverImageUrl: null },
] as Game[];

interface Options {
  playing?: InProgressExperience[];
  today?: DiaryDay | null;
  totalGames?: number;
  stored?: UnlockedAchievement[];
  recorded?: UnlockedAchievement[];
  steamPending?: Game[];
  byYear?: YearStat[];
  activity?: Observable<ActivityStats>;
}

function setup(options: Options = {}) {
  const stats = {
    getInProgress: vi.fn(() => of(options.playing ?? [run(10, 1, 'Resident Evil 2'), run(20, 2, 'Hades II')])),
    getSummary: vi.fn(() => of(summary(options.totalGames))),
    getByYear: vi.fn(() =>
      of(options.byYear ?? [
        { year: YEAR - 1, totalHours: 402, experienceCount: 5, averageRating: null },
        { year: YEAR, totalHours: 394, experienceCount: 4, averageRating: null },
      ]),
    ),
    getRecentActivity: vi.fn(
      () =>
        options.activity ??
        of({
          year: YEAR,
          totalHours: 3,
          activeDays: 1,
          days: [{ date: TODAY, hours: 3, gameCount: 1 }],
          currentStreak: { length: 2, startDate: null, endDate: null },
          longestStreak: { length: 4, startDate: null, endDate: null },
          weekdays: [],
        } as ActivityStats),
    ),
    getGameRankings: vi.fn(() =>
      of({
        longestPending: [
          { gameId: 7, gameName: 'Outer Wilds', experienceId: null, runLabel: null, pendingSince: '2025-01-05T10:00:00' },
        ],
      } as unknown as GameRankings),
    ),
    getBySaga: vi.fn(() => of([])),
    getTopRatedGames: vi.fn(() => of([])),
    getMostPlayedSingleplayer: vi.fn(() => of([])),
    getMostPlayedOnline: vi.fn(() => of([])),
  };
  const diary = {
    findDay: vi.fn(() =>
      options.today ? of(options.today) : throwError(() => new HttpErrorResponse({ status: 404 })),
    ),
  };
  const achievements = {
    getUnlocked: vi.fn(() => of(options.stored ?? [])),
    recordNew: vi.fn(() => (options.recorded ? of(options.recorded) : EMPTY)),
  };
  TestBed.configureTestingModule({
    imports: [Dashboard],
    providers: [
      provideRouter([]),
      provideTranslateService(),
      { provide: StatsService, useValue: stats },
      { provide: DiaryService, useValue: diary },
      { provide: AchievementService, useValue: achievements },
      { provide: GameService, useValue: { findAll: () => of(games) } },
      { provide: SagaService, useValue: { findAll: () => of([]) } },
      { provide: SteamService, useValue: { getPending: () => of(options.steamPending ?? []) } },
      { provide: PsnService, useValue: { getPending: () => of([]) } },
      { provide: RunFormLauncher, useValue: { saved$: EMPTY, openNewRun: vi.fn() } },
      { provide: InstallPromptService, useValue: { showBanner: signal(false) } },
      { provide: UserService, useValue: { displayName: signal('Demo') } },
    ],
  });
  TestBed.overrideComponent(Dashboard, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, stats, diary, achievements };
}

const href = (el: Element | null) => decodeURIComponent(el?.getAttribute('href') ?? '');

describe('Dashboard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no longer asks for or shows the all-time totals and rankings', () => {
    const { el, stats } = setup();
    expect(el.querySelector('[data-dashboard-stats]')).toBeNull();
    expect(stats.getBySaga).not.toHaveBeenCalled();
    expect(stats.getTopRatedGames).not.toHaveBeenCalled();
    expect(stats.getMostPlayedSingleplayer).not.toHaveBeenCalled();
    expect(stats.getMostPlayedOnline).not.toHaveBeenCalled();
    // Only "Your year" leads to Stats, for the current year.
    const statsLinks = [...el.querySelectorAll('a')].filter((a) => href(a).startsWith('/stats'));
    expect(statsLinks.map(href)).toEqual([`/stats?year=${YEAR}`]);
  });

  describe('daily phrase', () => {
    const phrase = (el: HTMLElement) => el.querySelector('[data-daily-phrase]')?.textContent?.trim();
    const nextDays = (count: number) =>
      Array.from({ length: count }, (_, i) => {
        vi.setSystemTime(new Date(YEAR, 11, 1 + i, 12));
        const text = phrase(setup().el);
        TestBed.resetTestingModule();
        return text;
      });

    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());

    it('changes every day, the runs in progress and year hours being one of them', () => {
      const seen = nextDays(20);
      seen.slice(1).forEach((text, i) => expect(text).not.toBe(seen[i]));
      expect(seen).toContain('dashboard.context.playing · dashboard.context.hours');
      expect(seen.every((text) => text?.startsWith('dashboard.'))).toBe(true);
    });

    it('waits for its data, and still shows when a request fails', () => {
      expect(phrase(setup({ activity: NEVER }).el)).toBeUndefined();
      TestBed.resetTestingModule();
      expect(phrase(setup({ activity: throwError(() => new HttpErrorResponse({ status: 500 })) }).el)).toBeTruthy();
    });
  });

  it('records the achievements unlocked on entering and names the new ones', () => {
    const { el, achievements } = setup({ recorded: [{ id: 'runs10', unlockedAt: '2026-12-14T10:00:00' }] as UnlockedAchievement[] });
    expect(achievements.recordNew).toHaveBeenCalled();
    expect(el.querySelector('[data-new-achievement]')).not.toBeNull();
    expect(el.querySelector('[data-next-achievement] app-achievement-badge')).not.toBeNull();
  });

  it('says today is not logged yet, opening today in the diary', () => {
    const { el, diary } = setup();
    expect(diary.findDay).toHaveBeenCalledWith(TODAY);
    const card = el.querySelector('[data-diary-card]')!;
    expect(card.getAttribute('data-diary-card')).toBe('empty');
    expect(href(card)).toBe(`/diary?date=${TODAY}`);
  });

  it('shows today\'s hours and two game names (+N) once logged', () => {
    const line = (gameId: number, gameName: string) => ({ gameId, gameName, hours: 1 }) as DiaryDay['games'][number];
    const { el } = setup({
      today: { date: TODAY, note: null, totalHours: 3, games: [line(1, 'A'), line(2, 'B'), line(3, 'C')] },
    });
    const card = el.querySelector('[data-diary-card]')!;
    expect(card.getAttribute('data-diary-card')).toBe('logged');
    expect(card.textContent).toContain('dashboard.diary.logged');
    expect(card.textContent!.replace(/\s+/g, ' ')).toContain('A · B +1');
    expect(href(card)).toBe(`/diary?date=${TODAY}`);
  });

  it('logs a session of each run in progress through the diary with the game set', () => {
    const { el } = setup();
    const links = [...el.querySelectorAll('[data-log-session]')];
    expect(links.map(href)).toEqual([`/diary?date=${TODAY}&game=1`, `/diary?date=${TODAY}&game=2`]);
    expect(links[1].getAttribute('aria-label')).toBe('dashboard.logSessionOf');
    expect(el.querySelectorAll('[data-playing-row]')).toHaveLength(1);
  });

  it('opens the run from the whole highlighted card, with log session as its only action', () => {
    const { el } = setup();
    const hero = el.querySelector('[data-playing-hero]')!;
    expect(href(hero.querySelector('[data-playing-hero-link]'))).toBe('/games/1/experiences/10');
    expect([...hero.querySelectorAll('a')].map(href)).toEqual(['/games/1/experiences/10', `/diary?date=${TODAY}&game=1`]);
    expect(hero.textContent).not.toContain('dashboard.viewRun');
  });

  it('suggests the game waiting longest when nothing is in progress', () => {
    const { el } = setup({ playing: [] });
    const empty = el.querySelector('[data-nothing-playing]')!;
    expect(empty.textContent).toContain('Outer Wilds');
    expect(el.querySelector('[data-log-session]')).toBeNull();
  });

  it('lists the backlog waiting longest, linking to the library\'s pending list', () => {
    const { el } = setup();
    const card = el.querySelector('[data-waiting]')!;
    expect(card.textContent).toContain('Outer Wilds');
    expect([...card.querySelectorAll('a')].map(href)).toContain('/games?status=PENDIENTE');
  });

  it('measures the year against the best earlier one', () => {
    const { el } = setup();
    expect(el.querySelector('[data-year-best]')!.textContent!.trim()).toBe('dashboard.year.behind');
  });

  it('asks to log days when the last two weeks are empty', () => {
    const { el } = setup({
      activity: of({
        year: YEAR,
        totalHours: 0,
        activeDays: 0,
        days: [],
        currentStreak: { length: 0, startDate: null, endDate: null },
        longestStreak: { length: 4, startDate: null, endDate: null },
        weekdays: [],
      } as ActivityStats),
    });
    expect(el.querySelector('[data-week-empty]')).not.toBeNull();
    expect(el.querySelector('[data-week-total]')).toBeNull();
  });

  it('shows the section error when the week fails', () => {
    const { el } = setup({ activity: throwError(() => new Error('down')) });
    expect(el.querySelector('[data-week] [role="alert"]')).not.toBeNull();
  });

  it('links the review notice to the sync page when Steam games wait for review', () => {
    const { el } = setup({ steamPending: [games[0]] });
    expect(href(el.querySelector('[data-review-notice]'))).toBe('/sync');
  });

  it('shows only the onboarding for an empty library', () => {
    const { el } = setup({ totalGames: 0 });
    expect(el.querySelector('#onboarding-title')).not.toBeNull();
    expect(el.querySelector('[data-playing]')).toBeNull();
    expect(el.querySelector('[data-diary-card]')).toBeNull();
  });
});
