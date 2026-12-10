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
import { waitingDays } from './stats-games.logic';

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

describe('Stats games page', () => {
  const limits: number[] = [];

  function setup(by: string | null = null, overrides: Partial<Record<keyof StatsService, () => Observable<unknown>>> = {}) {
    limits.length = 0;
    const queryParamMap = new BehaviorSubject(convertToParamMap(by ? { by } : {}));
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
            ...overrides,
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsGames, {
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

  it('shows one ranking at a time, the most played first, asking the full lists', () => {
    const { el } = setup();
    expect([...el.querySelectorAll('[data-ranking]')].map((s) => s.getAttribute('data-ranking'))).toEqual(['mostPlayed']);
    expect([...el.querySelectorAll('[data-game-rankings] a')].map((a) => a.getAttribute('href'))).toEqual([
      '/stats/games',
      '/stats/games?by=topRated',
      '/stats/games?by=mostReplayed',
      '/stats/games?by=longestRuns',
      '/stats/games?by=shortGems',
      '/stats/games?by=mostDaysPlayed',
    ]);
    expect(limits).toEqual([STATS_RANKING_LIMIT, STATS_RANKING_LIMIT, STATS_RANKING_LIMIT]);
  });

  it('sits in the rankings tab, on the games chip', () => {
    const { el } = setup();
    expect(el.querySelector('[data-stats-tabs] [aria-current="page"]')!.getAttribute('data-stats-tab')).toBe('rankings');
    expect([...el.querySelectorAll('[data-ranking-nav] a')].map((a) => a.getAttribute('href'))).toEqual(
      ['games', 'sagas', 'genres', 'platforms', 'studios', 'eras'].map((kind) => `/stats/${kind}`),
    );
    expect(el.querySelector('[data-ranking-nav] [aria-current="page"]')!.getAttribute('href')).toBe('/stats/games');
  });

  it('picks the ranking page and the order from two dropdowns on phones, replacing the history entry', () => {
    const { fixture, el } = setup('topRated');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const pick = (dropdown: string, index: number) => {
      el.querySelector<HTMLButtonElement>(`${dropdown} button`)!.click();
      fixture.detectChanges();
      el.querySelectorAll<HTMLElement>(`${dropdown} [role="option"]`)[index].click();
      fixture.detectChanges();
    };
    expect(el.querySelector('[data-ranking-kind] button')!.textContent).toContain('stats.rankings.games');
    expect(el.querySelector('[data-ranking-by] button')!.textContent).toContain('stats.games.topRated');

    pick('[data-ranking-kind]', 1);
    expect(navigate).toHaveBeenLastCalledWith(['/stats', 'sagas'], { replaceUrl: true });
    pick('[data-ranking-by]', 2);
    expect(navigate).toHaveBeenLastCalledWith(['/stats/games'], { queryParams: { by: 'mostReplayed' }, replaceUrl: true });
    pick('[data-ranking-by]', 0);
    expect(navigate).toHaveBeenLastCalledWith(['/stats/games'], { queryParams: {}, replaceUrl: true });
  });

  it('keeps the play mode switch when the picked mode has no games', () => {
    const { fixture, el } = setup(null, { getMostPlayedOnline: () => of([]) });
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode-phone] button')[1].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-ranking-empty]')).not.toBeNull();
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode-phone] button')[0].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toHaveLength(2);
  });

  it('falls back to the most played on an unknown ranking (pending games are in the library)', () => {
    const { el } = setup('longestPending');
    expect(el.querySelector('[data-ranking]')!.getAttribute('data-ranking')).toBe('mostPlayed');
  });

  it('switches the most played ranking between single player and online', () => {
    const { fixture, el } = setup();
    expect(rows(el, 'mostPlayed')).toEqual([expect.stringContaining('Elden Ring'), expect.stringContaining('Hades')]);
    // The run count from the library.
    expect(rows(el, 'mostPlayed')[0]).toContain('stats.runs');
    el.querySelectorAll<HTMLButtonElement>('[data-play-mode] button')[1].click();
    fixture.detectChanges();
    expect(rows(el, 'mostPlayed')).toEqual([expect.stringContaining('Fortnite')]);
  });

  it('ranks each game once, averaged over its rated runs, and links it to its game page', () => {
    const { el } = setup('topRated');
    expect(rows(el, 'topRated')).toEqual([expect.stringContaining('stats.games.ratedRuns'), expect.not.stringContaining('stats.games.ratedRuns')]);
    expect(links(el, 'topRated')).toEqual(['/games/1', '/games/5']);
  });

  it('links runs to their run page and replayed games to their game page', () => {
    expect(links(setup('longestRuns').el, 'longestRuns')).toEqual(['/games/1/experiences/11', '/games/2/experiences/21']);
    TestBed.resetTestingModule();
    const { el } = setup('mostReplayed');
    expect(links(el, 'mostReplayed')).toEqual(['/games/1']);
    expect(rows(el, 'mostReplayed')[0]).toContain('stats.runs');
  });

  it('explains the short gems rule', () => {
    const { el } = setup('shortGems');
    expect(el.querySelector('[data-ranking-hint]')!.textContent).toContain('stats.games.shortGemsHint');
    expect(rows(el, 'shortGems')).toEqual([expect.stringContaining('Inside')]);
  });

  it('shows an empty note on a ranking without rows', () => {
    const { el } = setup('mostDaysPlayed');
    expect(el.querySelector('[data-ranking="mostDaysPlayed"] [data-ranking-empty]')!.textContent).toContain('stats.games.noDiary');
  });

  it('offers a retry when a ranking fails to load', () => {
    const { el } = setup(null, { getGameRankings: () => throwError(() => new Error('down')) });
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
