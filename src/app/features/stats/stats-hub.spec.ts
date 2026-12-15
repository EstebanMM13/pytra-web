import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { PlatformService } from '../../core/services/platform.service';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsHub } from './stats-hub';
import { StatsLayout } from './stats-layout';
import { yearRun as run, yearSummary } from './stats-year.fixtures';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const LIBRARY = [
  {
    id: 1,
    name: 'Elden Ring',
    developer: 'FromSoftware',
    sagaId: null,
    coverImageUrl: 'er.jpg',
    totalHours: 200,
  },
  {
    id: 2,
    name: 'Witcher 3',
    developer: 'CDPR',
    sagaId: 1,
    coverImageUrl: 'w3.jpg',
    totalHours: 90,
  },
].map((g) => ({
  ...g,
  genres: [{ id: 5, name: 'RPG' }],
  sagaName: g.sagaId ? 'Zelda' : null,
  reviewStatus: 'REVIEWED',
  experienceCount: 1,
}));

/** A card's teaser visual and figure, found by the section it links to. */
const visual = (el: HTMLElement, link: string) =>
  el.querySelector<HTMLElement>(`[data-hub-card][href="${link}"] [data-hub-visual]`)!;
const figure = (el: HTMLElement, link: string) =>
  el.querySelector(`[data-hub-card][href="${link}"] [data-hub-figure]`)!.textContent!.trim();

/** The hero's runs by outcome and its tiles, as [label, figure]. */
const outcomes = (el: HTMLElement) =>
  [...el.querySelectorAll('[data-hub-outcome]')].map((o) =>
    ['dt', 'dd'].map((tag) => o.querySelector(tag)!.textContent!.trim()),
  );
const tiles = (el: HTMLElement) =>
  [...el.querySelectorAll('[data-hub-hero-tile]')].map((t) =>
    ['[data-tile-label]', '[data-figure]'].map((s) => t.querySelector(s)!.textContent!.trim()),
  );

/** The ratings card is the last one (it shares its link with the habits card). */
const ratingFigure = (el: HTMLElement) =>
  [...el.querySelectorAll('[data-hub-style] [data-hub-figure]')].at(-1)!.textContent!.trim();

describe('Stats summary', () => {
  function setup(
    overrides: Record<string, () => Observable<unknown>> = {},
    findAll: () => Observable<unknown> = () => of(LIBRARY),
    query: Record<string, string> = {},
  ) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    const saved$ = new Subject<void>();
    TestBed.configureTestingModule({
      imports: [StatsHub],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } },
        },
        { provide: RunFormLauncher, useValue: { saved$ } },
        {
          provide: GameService,
          useValue: { findAll },
        },
        { provide: PlatformService, useValue: { platforms: () => null, load: () => of([]) } },
        {
          provide: StatsService,
          useValue: {
            getYears: () => of([2026, 2024]),
            getRecentActivity: () =>
              of({ currentStreak: { length: 4 }, longestStreak: { length: 12 }, activeDays: 30 }),
            getByYear: () =>
              of([
                { year: 2024, totalHours: 80 },
                { year: 2026, totalHours: 12.5 },
              ]),
            // Undated runs and online hours outside the diary: the all-time total is above the years' 92,5 h.
            getSummary: () =>
              of({
                totalSingleplayerHours: 70,
                totalOnlineHours: 30,
                totalExperiences: 21,
                totalGames: 17,
                completedCount: 8,
                abandonedCount: 2,
                triedCount: 3,
                inProgressCount: 5,
                totalPlatinums: 4,
                totalFullCompletions: 2,
                averageRating: 7.9,
              }),
            getBySaga: () => of([{ sagaId: 1, sagaName: 'Zelda', gameCount: 3, totalHours: 90 }]),
            getByPlatform: () =>
              of({
                platforms: [
                  { platformId: 1, name: 'PlayStation 5', color: '#6b93f5', hours: 300 },
                  { platformId: 2, name: 'PC', color: null, hours: 100 },
                ],
              }),
            getByDeveloper: () => of({ topByHours: [{ developer: 'FromSoftware', hours: 250 }] }),
            getCompletion: () =>
              of({
                completedCount: 8,
                abandonedCount: 2,
                triedCount: 3,
                timeToFinish: { medianDays: 22.6 },
              }),
            getByGenre: () =>
              of([
                { genreId: 5, genreName: 'RPG', gameCount: 2, totalHours: 46.25 },
                { genreId: 6, genreName: 'SHOOTER', gameCount: 1, totalHours: 10 },
              ]),
            getMostPlayedSingleplayer: () =>
              of([{ gameId: 1, gameName: 'Elden Ring', totalHours: 200 }]),
            getMostPlayedOnline: () => of([]),
            getTopRatedGames: () =>
              of([{ gameId: 2, gameName: 'Witcher 3', rating: 9.5, ratedCount: 1, hours: 90 }]),
            getRatings: () =>
              of({
                mean: 7.94,
                ratedCount: 40,
                histogram: [
                  { from: 7, to: 7.5, count: 30 },
                  { from: 9, to: 9.5, count: 10 },
                ],
              }),
            ...overrides,
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsLayout, {
      remove: { imports: [Navbar] },
      add: { imports: [NavbarStub] },
    });
    const fixture = TestBed.createComponent(StatsHub);
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture, saved$ });
  }

  afterEach(() => TestBed.resetTestingModule());

  const ACTIVITY = '/stats/habits#activity';

  it('links every number one to its ranking, and the habits cards to their sections', () => {
    const el = setup();
    const links = (area: string) =>
      [...el.querySelectorAll(`${area} [data-hub-card]`)].map((a) => a.getAttribute('href'));
    expect(links('[data-hub-leaders]')).toEqual([
      '/stats/games?by=mostPlayed',
      '/stats/games?by=topRated',
      '/stats/collection/sagas',
      '/stats/collection/genres',
      '/stats/collection/platforms',
      '/stats/collection/studios',
    ]);
    expect(links('[data-hub-style]')).toEqual([
      ACTIVITY,
      '/stats/habits#play',
      '/stats/habits#ratings',
    ]);
  });

  it('ends every card with the tab it opens', () => {
    const el = setup();
    const destinations = (area: string) =>
      [...el.querySelectorAll(`${area} [data-hub-card]`)].map((a) =>
        a.querySelector('[data-hub-destination]')?.textContent?.trim(),
      );
    // Untranslated keys in tests: the tab name is the param, so the line reads as the key.
    expect(destinations('[data-hub-style]')).toEqual(Array(3).fill('stats.hub.seeIn'));
    expect(destinations('[data-hub-leaders]')).toEqual(Array(6).fill('stats.hub.seeIn'));
  });

  /** The summary with 2025 picked: its year summary, its activity and the years 2026, 2025 and 2024. */
  function setupYear(
    summary = yearSummary({}),
    extra: Record<string, () => Observable<unknown>> = {},
  ) {
    return setup(
      {
        getYears: () => of([2026, 2025, 2024]),
        getByYear: () =>
          of([
            { year: 2024, totalHours: 40 },
            { year: 2025, totalHours: 50 },
            { year: 2026, totalHours: 12.5 },
          ]),
        getYearSummary: () => of(summary),
        getActivity: () =>
          of({
            currentStreak: { length: 4 },
            longestStreak: { length: 12 },
            activeDays: 45,
            days: [],
            to: '2025-12-31',
          }),
        ...extra,
      },
      () => of(LIBRARY),
      { year: '2025' },
    );
  }

  /** The top-level sections of the summary, in order. */
  const SECTIONS: [string, string][] = [
    ['[data-hub-hero]', 'hero'],
    ['[data-hub-years]', 'years'],
    ['app-stats-month-hours', 'months'],
    ['[data-hub-best]', 'best'],
    ['[data-empty-year]', 'empty'],
    ['[data-hub-style]', 'habits'],
    ['[data-hub-leaders]', 'leaders'],
    ['app-stats-year-notes', 'notes'],
    ['[data-hub-year-runs]', 'runs'],
  ];
  const sections = (el: HTMLElement) =>
    [...el.querySelectorAll(SECTIONS.map(([selector]) => selector).join(', '))].map(
      (node) => SECTIONS.find(([selector]) => node.matches(selector))![1],
    );

  it('keeps one template for any period: a year adds its best games, its notes and its runs', () => {
    expect(sections(setup())).toEqual(['hero', 'years', 'habits', 'leaders']);
    TestBed.resetTestingModule();
    expect(sections(setupYear(yearSummary({ experienceCount: 3 })))).toEqual(['hero', 'best', 'months', 'habits', 'leaders', 'notes', 'runs']);
  });

  it('keeps the hours by month under the empty year card and under the load error', () => {
    const empty = yearSummary({ experienceCount: 0, totalHours: 0, completedCount: 0 });
    expect(sections(setupYear(empty)).slice(0, 3)).toEqual(['hero', 'empty', 'months']);
    TestBed.resetTestingModule();
    const el = setupYear(undefined, { getYearSummary: () => throwError(() => new Error('down')) });
    const order = [...el.querySelectorAll('[data-hub-hero], [data-year-failed], app-stats-month-hours')];
    expect(order.map((n) => n.hasAttribute('data-year-failed'))).toEqual([false, true, false]);
    expect(el.querySelector('[data-hub-runs]')).toBeNull();
    expect(tiles(el)).toEqual([]);
  });

  it('titles a year «Tu 2025», with arrows to the years with data around it', () => {
    const el = setupYear();
    expect(el.querySelector('h1')!.textContent).toContain('stats.heading.year');
    expect(el.querySelector('h1')!.textContent).toContain('2025');
    const step = (name: string) => el.querySelector(`[data-year-step="${name}"]`)!;
    expect(step('previous').getAttribute('href')).toBe('/stats?year=2024');
    expect(step('next').getAttribute('href')).toBe('/stats?year=2026');
    expect(step('previous').getAttribute('aria-label')).toBe('stats.period.previous');
    expect(el.querySelector('[data-hub-hero]')!.textContent).not.toContain('stats.allTime');
  });

  it('disables the arrow at the ends of the years with data', () => {
    const el = setup(
      {
        getYears: () => of([2025, 2024]),
        getYearSummary: () => of(yearSummary({})),
        getActivity: () => of({ activeDays: 1, days: [] }),
      },
      () => of(LIBRARY),
      {
        year: '2025',
      },
    );
    expect(el.querySelector('[data-year-step="next"]')!.getAttribute('aria-disabled')).toBe('true');
    expect(
      el.querySelector('[data-year-step="previous"]')!.getAttribute('aria-disabled'),
    ).toBeNull();
    TestBed.resetTestingModule();
    expect(setup().querySelector('[data-year-steps]')).toBeNull();
  });

  it("heads a year with its hours, its change against the year before, its GOTY's cover, its runs by outcome and three tiles", () => {
    const el = setupYear(
      yearSummary({
        experienceCount: 9,
        completedCount: 3,
        abandonedCount: 0,
        triedCount: 4,
        platinumCount: 2,
        fullCompletionCount: 3,
        experiences: [
          run(1, 'Hades', 'hades.jpg'),
          run(1, 'Hades', 'hades.jpg'),
          { ...run(2, 'Celeste', null), status: 'EN_CURSO' },
        ],
        goty: {
          gameId: 1,
          gameName: 'Hades',
          avgRating: 10,
          experienceCount: 1,
          totalHours: 40,
          coverImageUrl: 'goty.jpg',
        },
      }),
    );
    const hero = el.querySelector('[data-hub-hero]')!;
    expect(hero.querySelector('[data-hub-total]')!.textContent).toContain('50');
    expect(hero.querySelector('[data-hub-change]')!.textContent!.trim()).toBe(
      'stats.hub.hero.vsYear',
    );
    expect(hero.querySelector('img')!.getAttribute('src')).toContain('goty');
    expect(hero.querySelector('[data-hub-runs-total]')!.textContent!.trim()).toBe('9');
    expect(outcomes(el)).toEqual([
      ['years.stats.completed', '3'],
      ['years.stats.tried', '4'],
      ['years.stats.abandoned', '0'],
      ['years.stats.inProgress', '1'],
    ]);
    // An outcome at zero keeps its legend but draws no segment.
    const bar = hero.querySelector('[data-hub-runs] [role="img"]')!;
    expect(bar.getAttribute('aria-label')).toBe('stats.hub.hero.outcomes');
    expect(bar.querySelectorAll('[data-hub-outcome-bar]')).toHaveLength(3);
    expect(tiles(el)).toEqual([
      ['years.stats.platinums', '2'],
      ['stats.hub.hero.fullCompletions', '3'],
      ['years.stats.avgRating', '9,00'],
    ]);
  });

  it('mutes the tiles at zero and shows a dash without ratings', () => {
    const el = setupYear(yearSummary({ averageRating: null }));
    expect(tiles(el).map(([, value]) => value)).toEqual(['0', '0', '—']);
    const figures = [...el.querySelectorAll('[data-hub-hero-tile] [data-figure]')];
    expect(figures.every((f) => f.classList.contains('text-muted'))).toBe(true);
  });

  it('tells a record beside the hours of the year, and nothing for a plain year', () => {
    const highlight = (el: HTMLElement) => el.querySelector('[data-hub-highlight]')?.textContent?.trim();
    expect(highlight(setupYear(yearSummary({ platinumCount: 2 })))).toBe('years.highlight.mostHours');
    TestBed.resetTestingModule();
    const plain = setupYear(yearSummary({ platinumCount: 2 }), {
      getByYear: () => of([{ year: 2025, totalHours: 50 }, { year: 2026, totalHours: 90 }]),
    });
    expect(highlight(plain)).toBeUndefined();
  });

  it('splits the year hours between runs and online, only with online play', () => {
    const online = setupYear(
      yearSummary({
        onlineHours: 20,
        onlineGames: [
          { gameId: 7, gameName: 'Arena', coverImageUrl: null, hours: 20, dayCount: 9 },
        ],
      }),
    );
    expect(online.querySelector('[data-hub-hero] [data-hub-split]')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(
      setupYear(yearSummary({ onlineHours: 0, onlineGames: [] })).querySelector('[data-hub-split]'),
    ).toBeNull();
  });

  it('gives the habits and number ones the year: active days, the year leaders, links keeping it', () => {
    const getCompletion = vi.fn(() =>
      of({ completedCount: 1, abandonedCount: 0, triedCount: 0, timeToFinish: { medianDays: 3 } }),
    );
    const getBySaga = vi.fn(() => of([]));
    const el = setupYear(
      yearSummary({
        mostPlayed: [{ gameId: 2, gameName: 'Witcher 3', totalHours: 30 }],
        topRated: [
          { gameId: 1, gameName: 'Elden Ring', avgRating: 9.5, experienceCount: 1, totalHours: 20 },
        ],
      }),
      { getCompletion, getBySaga },
    );
    expect(getCompletion).toHaveBeenCalledWith(2025);
    expect(getBySaga).toHaveBeenCalledWith(2025);
    const figures = [...el.querySelectorAll('[data-hub-leaders] [data-hub-figure]')].map((f) =>
      f.textContent!.trim(),
    );
    expect(figures.slice(0, 2)).toEqual(['Witcher 3', 'Elden Ring']);
    const activity = el.querySelector('[data-hub-style] [data-hub-card]')!;
    expect(activity.textContent).toContain('stats.hub.activityYearHint');
    expect(activity.getAttribute('href')).toBe('/stats/habits?year=2025#activity');
    const links = [...el.querySelectorAll('[data-hub-leaders] [data-hub-card]')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links[0]).toBe('/stats/games?by=mostPlayed&year=2025');
    expect(links[1]).toBe('/stats/games?by=topRated&year=2025');
    expect(links.every((link) => link!.includes('year=2025'))).toBe(true);
    // Habits titles match the habits tab's sections.
    expect(
      [...el.querySelectorAll('[data-hub-style] [data-hub-card]')].map(
        (c) => c.querySelector('[data-hub-title]')?.textContent?.trim() ?? c.textContent,
      ),
    ).toEqual([
      expect.stringContaining('stats.habits.sections.activity'),
      expect.stringContaining('stats.habits.sections.play'),
      expect.stringContaining('stats.habits.sections.ratings'),
    ]);
  });

  it("links to the year's runs on the games tab", () => {
    const el = setupYear(yearSummary({ experienceCount: 12 }));
    expect(el.querySelector('[data-hub-year-runs]')!.getAttribute('href')).toBe(
      '/stats/games?year=2025&by=runs',
    );
  });

  it('shows the empty-year card instead of the best of the year when the year has nothing, but not for a year with only hours', () => {
    expect(
      setupYear(
        yearSummary({ experienceCount: 0, totalHours: 0, completedCount: 0 }),
      ).querySelector('[data-empty-year]'),
    ).not.toBeNull();
    TestBed.resetTestingModule();
    const hours = setupYear(
      yearSummary({ experienceCount: 0, totalHours: 9.6, completedCount: 0 }),
    );
    expect(hours.querySelector('[data-empty-year]')).toBeNull();
    expect(hours.querySelector('[data-hub-best]')).not.toBeNull();
  });

  it('is the summary tab of the stats area', () => {
    const tabs = [...setup().querySelectorAll('[data-stats-tab]')];
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual([
      '/stats',
      '/stats/games',
      '/stats/collection',
      '/stats/habits',
    ]);
    expect(tabs.map((a) => a.getAttribute('aria-current'))).toEqual(['true', null, null, null]);
  });

  it('shows a teaser figure per card', () => {
    const el = setup();
    const figures = [...el.querySelectorAll('[data-hub-figure]')].map((f) => f.textContent!.trim());
    expect(figures).toEqual([
      'stats.days',
      'stats.days',
      '7,94',
      'Elden Ring',
      'Witcher 3',
      'Zelda',
      'RPG',
      'PlayStation 5',
      'FromSoftware',
    ]);
  });

  it('charts the hours of every year, each opening the summary of that year', () => {
    const el = setup();
    const links = [...el.querySelectorAll('[data-hub-years] a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(['/stats?year=2024', '/stats?year=2026']));
  });

  it('draws a small visual of the same data on every card', () => {
    const el = setup();
    expect(el.querySelectorAll('[data-hub-visual]')).toHaveLength(9);
    // Activity: fixed cells (the card clips the oldest); platforms: one slice each; ratings: 11 whole points.
    expect(visual(el, ACTIVITY).querySelectorAll('[data-hub-day]')).toHaveLength(70);
    expect(
      visual(el, '/stats/collection/platforms').querySelectorAll('[data-hub-slice]'),
    ).toHaveLength(2);
    expect(
      visual(el, '/stats/collection/genres').querySelectorAll('[data-hub-slice]'),
    ).toHaveLength(2);
    // Habits: completed, abandoned and tried.
    expect(visual(el, '/stats/habits#play').querySelectorAll('[data-hub-slice]')).toHaveLength(3);
    expect(el.querySelectorAll('[data-hub-rating-bar]')).toHaveLength(11);
  });

  it('heads the page with the all-time hours and the number ones covers, and shows the covers of each', () => {
    const el = setup();
    const hero = el.querySelector('[data-hub-hero]')!;
    expect(hero.querySelector('[data-hub-total]')!.textContent).toContain('100 h');
    // No pills: the games and the runs by outcome are in the block below, the sagas in Collection.
    expect(hero.querySelector('app-stats-pill')).toBeNull();
    expect(
      hero.querySelectorAll('app-stats-cover-stack')[0].querySelectorAll('app-game-cover'),
    ).toHaveLength(2);
    expect(visual(el, '/stats/collection/genres').querySelectorAll('app-game-cover')).toHaveLength(
      2,
    );
    expect(visual(el, '/stats/collection/sagas').querySelectorAll('app-game-cover')).toHaveLength(
      1,
    );
    // The most played saga's progress beside its covers: 1 of its 1 game played.
    expect(
      visual(el, '/stats/collection/sagas').querySelector('[data-hub-saga-played]')!.textContent,
    ).toBe('1/1');
    expect(visual(el, '/stats/collection/studios').querySelectorAll('app-game-cover')).toHaveLength(
      1,
    );
    expect(visual(el, '/stats/games?by=mostPlayed').querySelectorAll('app-game-cover')).toHaveLength(
      1,
    );
    expect(visual(el, '/stats/games?by=topRated').querySelectorAll('app-game-cover')).toHaveLength(
      1,
    );
  });

  describe('covers of the number ones', () => {
    const game = (id: number, name: string, totalHours: number, partial: object = {}) => ({
      id,
      name,
      developer: 'FromSoftware',
      sagaId: 1,
      sagaName: 'Zelda',
      coverImageUrl: `${id}.jpg`,
      totalHours,
      genres: [{ id: 5, name: 'RPG' }],
      reviewStatus: 'CONFIRMED',
      experienceCount: totalHours ? 1 : 0,
      ...partial,
    });
    const covers = (root: Element) =>
      [...root.querySelectorAll('app-game-cover img')].map((img) => img.getAttribute('src'));
    const MOST_PLAYED = '/stats/games?by=mostPlayed';

    it('takes the most played game from single player and online together, adding both sides of a hybrid', () => {
      const library = [game(1, 'Elden Ring', 200), game(3, 'Apex Legends', 900), game(4, 'GTA V', 950)];
      const el = setup(
        {
          getMostPlayedSingleplayer: () =>
            of([
              { gameId: 1, gameName: 'Elden Ring', totalHours: 200 },
              { gameId: 4, gameName: 'GTA V', totalHours: 150 },
            ]),
          getMostPlayedOnline: () =>
            of([
              { gameId: 3, gameName: 'Apex Legends', totalHours: 900 },
              { gameId: 4, gameName: 'GTA V', totalHours: 800 },
            ]),
        },
        () => of(library),
      );
      expect(figure(el, MOST_PLAYED)).toBe('GTA V');
      expect(covers(visual(el, MOST_PLAYED))).toEqual(['4.jpg']);
    });

    it('never fills them with games that were not played or wait for review', () => {
      const library = [
        game(1, 'Played', 20),
        game(2, 'Never played', 0),
        game(3, 'In review', 500, { reviewStatus: 'PENDING_REVIEW' }),
      ];
      const el = setup({}, () => of(library));
      for (const section of ['sagas', 'genres', 'studios']) {
        expect(covers(visual(el, `/stats/collection/${section}`)), section).toEqual(['1.jpg']);
      }
    });

    it('only shows games played in the picked year, by their hours in it, online included', () => {
      // All time the first one leads; in 2025 it was not touched and the online one leads.
      const library = [game(1, 'Other year', 900), game(2, 'Run of the year', 300), game(3, 'Online', 100)];
      const summary = yearSummary({
        mostPlayed: [{ gameId: 2, gameName: 'Run of the year', totalHours: 10 }],
        experiences: [{ ...run(2, 'Run of the year', '2.jpg'), yearHours: 10 }],
        onlineHours: 40,
        onlineGames: [{ gameId: 3, gameName: 'Online', coverImageUrl: '3.jpg', hours: 40, dayCount: 9 }],
      });
      const el = setup(
        { getYears: () => of([2025]), getYearSummary: () => of(summary), getActivity: () => of({ activeDays: 1, longestStreak: {}, currentStreak: {}, days: [] }) },
        () => of(library),
        { year: '2025' },
      );
      expect(figure(el, `${MOST_PLAYED}&year=2025`)).toBe('Online');
      expect(covers(visual(el, `${MOST_PLAYED}&year=2025`))).toEqual(['3.jpg']);
      for (const section of ['sagas', 'genres', 'studios']) {
        expect(covers(visual(el, `/stats/collection/${section}?year=2025`)), section).toEqual(['3.jpg', '2.jpg']);
      }
      expect(covers(el.querySelector('[data-hub-hero]')!)).not.toContain('1.jpg');
    });
  });

  for (const [name, findAll] of [
    ['fails', () => throwError(() => new Error('down'))],
    ['is empty', () => of([])],
    ['has no covers', () => of(LIBRARY.map((g) => ({ ...g, coverImageUrl: null, totalHours: 0 })))],
  ] as const) {
    it(`keeps the hero and falls back to bars when the library ${name}`, () => {
      const el = setup({}, findAll);
      expect(el.querySelector('[data-hub-hero] [data-hub-total]')!.textContent).toContain('100 h');
      expect(visual(el, '/stats/collection/sagas').querySelector('app-game-cover')).toBeNull();
      expect(
        visual(el, '/stats/collection/sagas').querySelectorAll('[data-hub-slice]'),
      ).toHaveLength(1);
      expect(visual(el, '/stats/collection/studios').querySelector('app-game-cover')).toBeNull();
      expect(
        visual(el, '/stats/collection/studios').querySelectorAll('[data-hub-studio-bar]'),
      ).toHaveLength(1);
    });
  }

  it('shows the hero with a dash when the all-time summary fails', () => {
    const el = setup({ getSummary: () => throwError(() => new Error('down')) });
    expect(el.querySelector('[data-hub-hero] [data-hub-total]')!.textContent!.trim()).toBe('—');
  });

  it('shows a dash on a section whose teaser failed, keeping the others', () => {
    const el = setup({ getRatings: () => throwError(() => new Error('down')) });
    expect(ratingFigure(el)).toBe('—');
    expect(figure(el, '/stats/collection/studios')).toBe('FromSoftware');
  });

  it('reloads the teasers when a run is saved from the "+" menu', () => {
    let mean = 7;
    const el = setup({ getRatings: () => of({ mean, ratedCount: 1 }) });
    mean = 9;
    el.saved$.next();
    el.fixture.detectChanges();
    expect(ratingFigure(el)).toBe('9,00');
  });

  it('adds the runs and online split and the all-time figures to the hero', () => {
    const el = setup();
    const hero = el.querySelector('[data-hub-hero]')!;
    expect(hero.querySelector('[data-hub-split]')).not.toBeNull();
    expect(hero.querySelector('[data-hub-runs-total]')!.textContent!.trim()).toBe('21');
    expect(outcomes(el).map(([, count]) => count)).toEqual(['8', '3', '2', '5']);
    expect(tiles(el).map(([, value]) => value)).toEqual(['4', '2', '7,90']);
  });

  it('tells since when and how many years have been played, only counting years with hours', () => {
    const el = setup({
      getByYear: () =>
        of([
          { year: 2019, totalHours: 0 },
          { year: 2024, totalHours: 80 },
          { year: 2026, totalHours: 12.5 },
        ]),
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      stats: { hub: { hero: { since: 'desde {{year}}', yearsPlayed: '{{count}} años' } } },
    });
    translate.use('es');
    el.fixture.detectChanges();
    const line = el.querySelector('[data-hub-since]')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(line).toBe('desde 2024 · 2 años');
    TestBed.resetTestingModule();
    expect(setupYear().querySelector('[data-hub-since]')).toBeNull();
  });

  it('mutes the outcomes at zero in the legend and leaves them out of the bar', () => {
    const el = setup({
      getSummary: () =>
        of({ totalExperiences: 41, totalGames: 39, completedCount: 34, abandonedCount: 3, inProgressCount: 4 }),
    });
    const muted = [...el.querySelectorAll('[data-hub-outcome] dd')].map((d) => d.classList.contains('text-muted'));
    expect(outcomes(el).map(([, count]) => count)).toEqual(['34', '0', '3', '4']);
    expect(muted).toEqual([false, true, false, false]);
    expect(el.querySelectorAll('[data-hub-outcome-bar]')).toHaveLength(3);
  });

  it('highlights the best year of the hours by year', () => {
    const el = setup();
    const rest = [...el.querySelectorAll('[data-hub-years] app-recent-bar-chart')].map((chart) =>
      [...chart.querySelectorAll('.mbc-bar')].map((bar) => bar.classList.contains('mbc-rest')),
    );
    expect(rest).toEqual([[false, true], [false, true]]);
  });

  it('sets the best year, the mean per year and the years played beside the hours by year', () => {
    const el = setup();
    const aside = el.querySelector('[data-hub-years] [data-hub-years-overview]')!;
    expect(aside.textContent).toContain('2024');
    expect(aside.textContent).toContain('stats.hub.years.best');
    expect(aside.textContent).toContain('stats.hub.years.average');
  });
});
