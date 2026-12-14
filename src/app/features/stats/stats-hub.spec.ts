import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { PlatformService } from '../../core/services/platform.service';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsHub } from './stats-hub';
import { StatsLayout } from './stats-layout';
import { yearSummary } from './stats-year.fixtures';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const LIBRARY = [
  { id: 1, name: 'Elden Ring', developer: 'FromSoftware', sagaId: null, coverImageUrl: 'er.jpg', totalHours: 200 },
  { id: 2, name: 'Witcher 3', developer: 'CDPR', sagaId: 1, coverImageUrl: 'w3.jpg', totalHours: 90 },
].map((g) => ({ ...g, genres: [{ id: 5, name: 'RPG' }], sagaName: g.sagaId ? 'Zelda' : null, reviewStatus: 'REVIEWED', experienceCount: 1 }));

/** A card's teaser visual and figure, found by the section it links to. */
const visual = (el: HTMLElement, link: string) => el.querySelector<HTMLElement>(`[data-hub-card][href="${link}"] [data-hub-visual]`)!;
const figure = (el: HTMLElement, link: string) =>
  el.querySelector(`[data-hub-card][href="${link}"] [data-hub-figure]`)!.textContent!.trim();

/** The ratings card is the last one (it shares its link with the habits card). */
const ratingFigure = (el: HTMLElement) => [...el.querySelectorAll('[data-hub-style] [data-hub-figure]')].at(-1)!.textContent!.trim();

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
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } } },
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
            getByYear: () => of([{ year: 2024, totalHours: 80 }, { year: 2026, totalHours: 12.5 }]),
            // Undated runs and online hours outside the diary: the all-time total is above the years' 92,5 h.
            getSummary: () =>
              of({ totalSingleplayerHours: 70, totalOnlineHours: 30, totalExperiences: 21, totalPlatinums: 4, totalFullCompletions: 2, averageRating: 7.9 }),
            getBySaga: () => of([{ sagaId: 1, sagaName: 'Zelda', gameCount: 3, totalHours: 90 }]),
            getByPlatform: () =>
              of({
                platforms: [
                  { platformId: 1, name: 'PlayStation 5', color: '#6b93f5', hours: 300 },
                  { platformId: 2, name: 'PC', color: null, hours: 100 },
                ],
              }),
            getByDeveloper: () => of({ topByHours: [{ developer: 'FromSoftware', hours: 250 }] }),
            getCompletion: () => of({ completedCount: 8, abandonedCount: 2, triedCount: 3, timeToFinish: { medianDays: 22.6 } }),
            getByGenre: () =>
              of([
                { genreId: 5, genreName: 'RPG', gameCount: 2, totalHours: 46.25 },
                { genreId: 6, genreName: 'SHOOTER', gameCount: 1, totalHours: 10 },
              ]),
            getMostPlayedSingleplayer: () => of([{ gameId: 1, gameName: 'Elden Ring', totalHours: 200 }]),
            getTopRatedGames: () => of([{ gameId: 2, gameName: 'Witcher 3', rating: 9.5, ratedCount: 1, hours: 90 }]),
            getRatings: () =>
              of({ mean: 7.94, ratedCount: 40, histogram: [{ from: 7, to: 7.5, count: 30 }, { from: 9, to: 9.5, count: 10 }] }),
            ...overrides,
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsLayout, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsHub);
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture, saved$ });
  }

  afterEach(() => TestBed.resetTestingModule());

  const ACTIVITY = '/stats/habits#activity';

  it('links every number one to its ranking, and the habits cards to their sections', () => {
    const el = setup();
    const links = (area: string) => [...el.querySelectorAll(`${area} [data-hub-card]`)].map((a) => a.getAttribute('href'));
    expect(links('[data-hub-leaders]')).toEqual([
      '/stats/games',
      '/stats/games?by=topRated',
      '/stats/collection/sagas',
      '/stats/collection/genres',
      '/stats/collection/platforms',
      '/stats/collection/studios',
    ]);
    expect(links('[data-hub-style]')).toEqual([ACTIVITY, '/stats/habits#play', '/stats/habits#ratings']);
  });

  it('ends every card with the tab it opens', () => {
    const el = setup();
    const destinations = (area: string) =>
      [...el.querySelectorAll(`${area} [data-hub-card]`)].map((a) => a.querySelector('[data-hub-destination]')?.textContent?.trim());
    // Untranslated keys in tests: the tab name is the param, so the line reads as the key.
    expect(destinations('[data-hub-style]')).toEqual(Array(3).fill('stats.hub.seeIn'));
    expect(destinations('[data-hub-leaders]')).toEqual(Array(6).fill('stats.hub.seeIn'));
  });

  it('shows the year in review instead of the all-time summary when a year is picked', () => {
    const el = setup({ getYearSummary: () => of(yearSummary({ year: 2024 })) }, () => of(LIBRARY), { year: '2024' });
    expect(el.querySelector('app-stats-year-review')).not.toBeNull();
    expect(el.querySelector('[data-hub-hero]')).toBeNull();
    expect(el.querySelector('[data-hub-leaders]')).toBeNull();
  });

  it('is the summary tab of the stats area', () => {
    const tabs = [...setup().querySelectorAll('[data-stats-tab]')];
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual(['/stats', '/stats/games', '/stats/collection', '/stats/habits']);
    expect(tabs.map((a) => a.getAttribute('aria-current'))).toEqual(['true', null, null, null]);
  });

  it('shows a teaser figure per card', () => {
    const el = setup();
    const figures = [...el.querySelectorAll('[data-hub-figure]')].map((f) => f.textContent!.trim());
    expect(figures).toEqual(['stats.days', 'stats.days', '7,94', 'Elden Ring', 'Witcher 3', 'Zelda', 'RPG', 'PlayStation 5', 'FromSoftware']);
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
    expect(visual(el, '/stats/collection/platforms').querySelectorAll('[data-hub-slice]')).toHaveLength(2);
    expect(visual(el, '/stats/collection/genres').querySelectorAll('[data-hub-slice]')).toHaveLength(2);
    // Habits: completed, abandoned and tried.
    expect(visual(el, '/stats/habits#play').querySelectorAll('[data-hub-slice]')).toHaveLength(3);
    expect(el.querySelectorAll('[data-hub-rating-bar]')).toHaveLength(11);
  });

  it('heads the page with the all-time hours and the number ones covers, and shows the covers of each', () => {
    const el = setup();
    const hero = el.querySelector('[data-hub-hero]')!;
    expect(hero.querySelector('[data-hub-total]')!.textContent).toContain('100 h');
    // Pills: completed and tried runs among them.
    expect(hero.textContent).toContain('stats.platforms.completed');
    expect(hero.textContent).toContain('stats.platforms.tried');
    expect(hero.querySelectorAll('app-stats-cover-stack')[0].querySelectorAll('app-game-cover')).toHaveLength(2);
    expect(visual(el, '/stats/collection/genres').querySelectorAll('app-game-cover')).toHaveLength(2);
    expect(visual(el, '/stats/collection/sagas').querySelectorAll('app-game-cover')).toHaveLength(1);
    // The most played saga's progress beside its covers: 1 of its 1 game played.
    expect(visual(el, '/stats/collection/sagas').querySelector('[data-hub-saga-played]')!.textContent).toBe('1/1');
    expect(visual(el, '/stats/collection/studios').querySelectorAll('app-game-cover')).toHaveLength(1);
    expect(visual(el, '/stats/games').querySelectorAll('app-game-cover')).toHaveLength(1);
    expect(visual(el, '/stats/games?by=topRated').querySelectorAll('app-game-cover')).toHaveLength(1);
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
      expect(visual(el, '/stats/collection/sagas').querySelectorAll('[data-hub-slice]')).toHaveLength(1);
      expect(visual(el, '/stats/collection/studios').querySelector('app-game-cover')).toBeNull();
      expect(visual(el, '/stats/collection/studios').querySelectorAll('[data-hub-studio-bar]')).toHaveLength(1);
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
    const figures = [...hero.querySelectorAll('[data-hub-hero-figure]')].map((f) => f.textContent!.replace(/\s+/g, ' ').trim());
    expect(figures).toEqual([
      expect.stringContaining('21'),
      expect.stringContaining('4'),
      expect.stringContaining('2'),
      expect.stringContaining('7,90'),
    ]);
  });

  it('sets the best year, the mean per year and the years played beside the hours by year', () => {
    const el = setup();
    const aside = el.querySelector('[data-hub-years] [data-hub-years-overview]')!;
    expect(aside.textContent).toContain('2024');
    expect(aside.textContent).toContain('stats.hub.years.best');
    expect(aside.textContent).toContain('stats.hub.years.average');
  });
});
