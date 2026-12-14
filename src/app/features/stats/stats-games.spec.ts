import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { GameRankings } from '../../core/models/stats.model';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { STATS_RANKING_LIMIT, StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsGames } from './stats-games';
import { StatsLayout } from './stats-layout';
import { waitingDays } from './stats-games.logic';
import { yearSummary } from './stats-year.fixtures';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const RANKINGS: GameRankings = {
  mostReplayed: [{ gameId: 1, gameName: 'Elden Ring', runCount: 3, hours: 200 }],
  longestRuns: [
    { experienceId: 11, gameId: 1, gameName: 'Elden Ring', runLabel: 'NG', hours: 120 },
    { experienceId: 21, gameId: 2, gameName: 'Hades', runLabel: 'First', hours: 40 },
  ],
  shortGems: [{ gameId: 3, gameName: 'Inside', rating: 9, hours: 4 }],
  mostDaysPlayed: [],
  longestPending: [
    // Announced, no runs yet: pending since it was added (no run to link).
    {
      gameId: 6,
      gameName: 'GTA VI',
      experienceId: null,
      runLabel: null,
      pendingSince: '2023-12-05T08:00:00',
    },
    {
      gameId: 4,
      gameName: 'Persona 5',
      experienceId: 41,
      runLabel: null,
      pendingSince: '2024-03-05T08:00:00',
    },
  ],
};

const YEAR = yearSummary({
  mostPlayed: [{ gameId: 2, gameName: 'Hades', totalHours: 30 }],
  topRated: [{ gameId: 2, gameName: 'Hades', avgRating: 9, experienceCount: 1, totalHours: 30 }],
  onlineGames: [{ gameId: 7, gameName: 'Arena', coverImageUrl: null, hours: 12, dayCount: 4 }],
});

describe('Stats games page', () => {
  const limits: number[] = [];

  function setup(
    by: string | null = null,
    overrides: Partial<Record<keyof StatsService, () => Observable<unknown>>> = {},
    params: Record<string, string> = {},
  ) {
    limits.length = 0;
    const queryParamMap = new BehaviorSubject(convertToParamMap(by ? { ...params, by } : params));
    TestBed.configureTestingModule({
      imports: [StatsGames],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } },
        },
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        {
          provide: GameService,
          useValue: {
            findAll: () =>
              of([
                {
                  id: 1,
                  name: 'Elden Ring',
                  coverImageUrl: 'er.jpg',
                  totalHours: 200,
                  experienceCount: 3,
                },
              ]),
          },
        },
        {
          provide: StatsService,
          useValue: {
            getByYear: () => of([]),
            getYears: () => of([]),
            getMostPlayedSingleplayer: (limit: number) => {
              limits.push(limit);
              return of([
                { gameId: 1, gameName: 'Elden Ring', totalHours: 200 },
                { gameId: 2, gameName: 'Hades', totalHours: 60 },
              ]);
            },
            getMostPlayedOnline: (limit: number) => {
              limits.push(limit);
              return of([{ gameId: 5, gameName: 'Fortnite', totalHours: 300 }]);
            },
            getTopRatedGames: (limit: number) => {
              limits.push(limit);
              return of([
                { gameId: 1, gameName: 'Elden Ring', rating: 9.5, ratedCount: 2, hours: 200 },
                { gameId: 5, gameName: 'Fortnite', rating: 8, ratedCount: 1, hours: 300 },
              ]);
            },
            getGameRankings: () => of(RANKINGS),
            getRuns: () => of({ items: [], total: 0, page: 0, size: 50 }),
            ...overrides,
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsLayout, {
      remove: { imports: [Navbar] },
      add: { imports: [NavbarStub] },
    });
    const fixture = TestBed.createComponent(StatsGames);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const rows = (el: HTMLElement, ranking: string) =>
    [...el.querySelectorAll(`[data-ranking="${ranking}"] [data-bar-row]`)].map((row) =>
      row.textContent!.replace(/\s+/g, ' ').trim(),
    );
  const links = (el: HTMLElement, ranking: string) =>
    [...el.querySelectorAll(`[data-ranking="${ranking}"] [data-bar-link]`)].map((a) =>
      a.getAttribute('href'),
    );

  afterEach(() => TestBed.resetTestingModule());

  it('opens on every run, then one ranking at a time, asking the full lists', () => {
    const { el } = setup();
    expect(el.querySelector('[data-all-runs]')).not.toBeNull();
    expect(el.querySelector('[data-ranking]')).toBeNull();
    expect(el.querySelector('[data-year-runs]')).toBeNull();
    expect(
      el.querySelector('[data-subnav] [aria-current="page"]')!.getAttribute('data-subnav-item'),
    ).toBe('runs');
    TestBed.resetTestingModule();
    const ranking = setup('mostPlayed').el;
    expect(
      [...ranking.querySelectorAll('[data-ranking]')].map((s) => s.getAttribute('data-ranking')),
    ).toEqual(['mostPlayed']);
    expect([...ranking.querySelectorAll('[data-subnav] a')].map((a) => a.getAttribute('href'))).toEqual([
      '/stats/games',
      '/stats/games?by=mostPlayed',
      '/stats/games?by=topRated',
      '/stats/games?by=mostReplayed',
      '/stats/games?by=longestRuns',
      '/stats/games?by=shortGems',
      '/stats/games?by=mostDaysPlayed',
    ]);
    expect(
      ranking.querySelector('[data-subnav] [aria-current="page"]')!.getAttribute('data-subnav-item'),
    ).toBe('mostPlayed');
    expect(ranking.querySelector('[data-game-rankings]')).toBeNull();
    expect(limits).toEqual([STATS_RANKING_LIMIT, STATS_RANKING_LIMIT, STATS_RANKING_LIMIT]);
  });

  it('sits in the games tab, all time by default', () => {
    const { el } = setup();
    expect(
      el.querySelector('[data-stats-tabs] [aria-current="true"]')!.getAttribute('data-stats-tab'),
    ).toBe('games');
    expect(el.querySelector('[data-period-button]')!.getAttribute('data-period')).toBe('all');
  });

  it('keeps the picked year in every section and tab link, the runs first', () => {
    const { el } = setup(
      null,
      { getByYear: () => of([]), getYears: () => of([2026, 2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    expect(el.querySelector('[data-subnav-item="topRated"]')!.getAttribute('href')).toBe(
      '/stats/games?by=topRated&year=2025',
    );
    expect(el.querySelector('[data-stats-tab="habits"]')!.getAttribute('href')).toBe(
      '/stats/habits?year=2025',
    );
    expect(el.querySelector('[data-period-button]')!.getAttribute('data-period')).toBe('2025');
    // A year opens on its runs.
    expect(el.querySelector('[data-year-runs]')).not.toBeNull();
    expect(el.querySelector('[data-ranking]')).toBeNull();
    TestBed.resetTestingModule();
    // The most played of the year, from its summary (single player and online mixed by default).
    const mostPlayed = setup(
      'mostPlayed',
      { getByYear: () => of([]), getYears: () => of([2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    expect(rows(mostPlayed.el, 'mostPlayed')).toEqual([
      expect.stringContaining('Hades'),
      expect.stringContaining('Arena'),
    ]);
  });

  it('offers the runs as the first section, with a year or without', () => {
    const year = setup(
      null,
      { getByYear: () => of([]), getYears: () => of([2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    const keys = (el: HTMLElement) =>
      [...el.querySelectorAll('nav [data-subnav-item]')].map((a) =>
        a.getAttribute('data-subnav-item'),
      );
    expect(keys(year.el)[0]).toBe('runs');
    expect(year.el.querySelector('[data-subnav-item="runs"]')!.getAttribute('href')).toBe(
      '/stats/games?year=2025',
    );
    // The most played moves to ?by= once it is not the first section.
    expect(year.el.querySelector('[data-subnav-item="mostPlayed"]')!.getAttribute('href')).toBe(
      '/stats/games?by=mostPlayed&year=2025',
    );
    TestBed.resetTestingModule();
    expect(keys(setup().el)[0]).toBe('runs');
  });

  it("shows the year's runs on ?by=runs, every run without a year", () => {
    const runs = setup(
      'runs',
      { getByYear: () => of([]), getYears: () => of([2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    expect(runs.el.querySelector('[data-year-runs]')).not.toBeNull();
    expect(runs.el.querySelector('[data-ranking]')).toBeNull();
    expect(
      runs.el.querySelector('[data-subnav-item="runs"]')!.getAttribute('aria-current'),
    ).not.toBeNull();
    TestBed.resetTestingModule();
    const allTime = setup('runs');
    expect(allTime.el.querySelector('[data-year-runs]')).toBeNull();
    expect(allTime.el.querySelector('[data-all-runs]')).not.toBeNull();
    expect(allTime.el.querySelector('[data-ranking]')).toBeNull();
  });

  it("ranks the year's online games and best rated games from its summary", () => {
    const { el, fixture } = setup(
      'mostPlayed',
      { getByYear: () => of([]), getYears: () => of([2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode] button')[2].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toEqual([expect.stringContaining('Arena')]);
    TestBed.resetTestingModule();
    const rated = setup(
      'topRated',
      { getByYear: () => of([]), getYears: () => of([2025]), getYearSummary: () => of(YEAR) },
      { year: '2025' },
    );
    expect(links(rated.el, 'topRated')).toEqual(['/games/2']);
  });

  it('asks the game rankings of the picked year, or of all time without one', () => {
    const asked: (number | null)[] = [];
    const getGameRankings = (year: number | null = null) => {
      asked.push(year);
      return of(RANKINGS);
    };
    const { el } = setup(
      'longestRuns',
      {
        getByYear: () => of([]),
        getYears: () => of([2025]),
        getYearSummary: () => of(YEAR),
        getGameRankings,
      } as never,
      { year: '2025' },
    );
    expect(asked).toEqual([2025]);
    TestBed.resetTestingModule();
    asked.length = 0;
    setup('longestRuns', { getGameRankings } as never);
    expect(asked).toEqual([null]);
  });

  it('picks the ranking from a dropdown on phones, replacing the history entry', () => {
    const { fixture, el } = setup('topRated');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const pick = (index: number) => {
      el.querySelector<HTMLButtonElement>('[data-subnav-select] button')!.click();
      fixture.detectChanges();
      el.querySelectorAll<HTMLElement>('[data-subnav-select] [role="option"]')[index].click();
      fixture.detectChanges();
    };
    expect(el.querySelector('[data-subnav-select] button')!.textContent).toContain(
      'stats.games.topRated',
    );

    pick(3);
    expect(navigate).toHaveBeenLastCalledWith(['/stats/games'], {
      queryParams: { by: 'mostReplayed' },
      replaceUrl: true,
    });
    pick(0);
    expect(navigate).toHaveBeenLastCalledWith(['/stats/games'], {
      queryParams: {},
      replaceUrl: true,
    });
  });

  it('keeps the play mode switch when the picked mode has no games', () => {
    const { fixture, el } = setup('mostPlayed', { getMostPlayedOnline: () => of([]) });
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode-phone] button')[2].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-ranking-empty]')).not.toBeNull();
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode-phone] button')[1].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toHaveLength(2);
  });

  it('falls back to the runs on an unknown ranking (pending games are in the library)', () => {
    const { el } = setup('longestPending');
    expect(el.querySelector('[data-all-runs]')).not.toBeNull();
    expect(el.querySelector('[data-ranking]')).toBeNull();
  });

  it('switches the most played ranking between all, single player and online', () => {
    const { fixture, el } = setup('mostPlayed');
    const modes = () => el.querySelectorAll<HTMLButtonElement>('[data-play-mode] button');
    expect([...modes()].map((b) => b.textContent!.trim())).toEqual([
      'stats.games.all',
      'stats.games.single',
      'stats.games.online',
    ]);
    // All, by default: both lists mixed by hours, the online game tagged as online.
    expect(rows(el, 'mostPlayed')).toEqual([
      expect.stringContaining('Fortnite'),
      expect.stringContaining('Elden Ring'),
      expect.stringContaining('Hades'),
    ]);
    expect(rows(el, 'mostPlayed')[0]).toContain('stats.games.online');
    modes()[1].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toEqual([
      expect.stringContaining('Elden Ring'),
      expect.stringContaining('Hades'),
    ]);
    // The run count from the library.
    expect(rows(el, 'mostPlayed')[0]).toContain('stats.runs');
    modes()[2].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toEqual([expect.stringContaining('Fortnite')]);
  });

  it('ranks each game once, averaged over its rated runs, and links it to its game page', () => {
    const { el } = setup('topRated');
    expect(rows(el, 'topRated')).toEqual([
      expect.stringContaining('stats.games.ratedRuns'),
      expect.not.stringContaining('stats.games.ratedRuns'),
    ]);
    expect(links(el, 'topRated')).toEqual(['/games/1', '/games/5']);
  });

  it('links runs to their run page and replayed games to their game page', () => {
    expect(links(setup('longestRuns').el, 'longestRuns')).toEqual([
      '/games/1/experiences/11',
      '/games/2/experiences/21',
    ]);
    TestBed.resetTestingModule();
    const { el } = setup('mostReplayed');
    expect(links(el, 'mostReplayed')).toEqual(['/games/1']);
    expect(rows(el, 'mostReplayed')[0]).toContain('stats.runs');
  });

  it('explains the short gems rule', () => {
    const { el } = setup('shortGems');
    expect(el.querySelector('[data-ranking-hint]')!.textContent).toContain(
      'stats.games.shortGemsHint',
    );
    expect(rows(el, 'shortGems')).toEqual([expect.stringContaining('Inside')]);
  });

  it('shows an empty note on a ranking without rows', () => {
    const { el } = setup('mostDaysPlayed');
    expect(
      el.querySelector('[data-ranking="mostDaysPlayed"] [data-ranking-empty]')!.textContent,
    ).toContain('stats.games.noDiary');
  });

  it('offers a retry when a ranking fails to load', () => {
    const { el } = setup('mostPlayed', { getGameRankings: () => throwError(() => new Error('down')) });
    expect(el.querySelector('[data-ranking]')).toBeNull();
    expect(el.querySelector('app-stats-load-error')).not.toBeNull();
  });
});

describe('waitingDays', () => {
  it('counts whole days since the pending date, never negative nor for a bad date', () => {
    const now = new Date('2024-03-15T09:00:00');
    expect(waitingDays('2024-03-05T08:00:00', now)).toBe(10);
    expect(waitingDays('2024-03-20T08:00:00', now)).toBe(0);
    expect(waitingDays('nope', now)).toBe(0);
  });
});
