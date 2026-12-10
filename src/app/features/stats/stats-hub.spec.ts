import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { PlatformService } from '../../core/services/platform.service';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { todayIso } from '../../shared/utils/run-dates';
import { StatsHub } from './stats-hub';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const LIBRARY = [
  { id: 1, name: 'Elden Ring', developer: 'FromSoftware', sagaId: null, coverImageUrl: 'er.jpg', totalHours: 200 },
  { id: 2, name: 'Witcher 3', developer: 'CDPR', sagaId: 1, coverImageUrl: 'w3.jpg', totalHours: 90 },
].map((g) => ({ ...g, genres: [{ id: 5, name: 'RPG' }], sagaName: g.sagaId ? 'Zelda' : null, reviewStatus: 'REVIEWED', experienceCount: 1 }));

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('Stats summary', () => {
  function setup(
    overrides: Record<string, () => Observable<unknown>> = {},
    findAll: () => Observable<unknown> = () => of(LIBRARY),
  ) {
    const saved$ = new Subject<void>();
    TestBed.configureTestingModule({
      imports: [StatsHub],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$ } },
        {
          provide: GameService,
          useValue: { findAll },
        },
        { provide: PlatformService, useValue: { platforms: () => null, load: () => of([]) } },
        {
          provide: StatsService,
          useValue: {
            getActivity: () =>
              of({
                currentStreak: { length: 4 },
                longestStreak: { length: 12 },
                activeDays: 30,
                days: [{ date: todayIso(), hours: 2, gameCount: 1 }],
              }),
            getByYear: () => of([{ year: 2024, totalHours: 80 }, { year: 2026, totalHours: 12.5 }]),
            // Undated runs and online hours outside the diary: the all-time total is above the years' 92,5 h.
            getSummary: () => of({ totalSingleplayerHours: 70, totalOnlineHours: 30 }),
            getBySaga: () => of([{ sagaId: 1, sagaName: 'Zelda', gameCount: 3, totalHours: 90 }]),
            getByPlatform: () =>
              of({
                platforms: [
                  { platformId: 1, name: 'PlayStation 5', color: '#6b93f5', hours: 300 },
                  { platformId: 2, name: 'PC', color: null, hours: 100 },
                ],
              }),
            getByDeveloper: () => of({ topByHours: [{ developer: 'FromSoftware', hours: 250 }] }),
            getCompletion: () => of({ completedCount: 8, abandonedCount: 2, triedCount: 3, timeToFinish: { medianDays: 22.6, averageDays: 34.2 } }),
            getByGenre: () =>
              of([
                { genreId: 5, genreName: 'RPG', gameCount: 2, totalHours: 46.25 },
                { genreId: 6, genreName: 'SHOOTER', gameCount: 1, totalHours: 10 },
              ]),
            getMostPlayedSingleplayer: () => of([{ gameId: 1, gameName: 'Elden Ring', totalHours: 200 }]),
            getTopRatedGames: () => of([{ gameId: 2, gameName: 'Witcher 3', rating: 9.5, ratedCount: 1, hours: 90 }]),
            getRatings: () =>
              of({ mean: 7.94, ratedCount: 40, histogram: [{ from: 7, to: 7.5, count: 30 }, { from: 9, to: 9.5, count: 10 }] }),
            getByReleaseEra: () => of({ byDecade: [{ decade: 2010, gameCount: 4, hours: 120 }, { decade: 1990, gameCount: 1, hours: 8 }] }),
            ...overrides,
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsHub, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsHub);
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture, saved$ });
  }

  afterEach(() => TestBed.resetTestingModule());

  const ACTIVITY = `/years/${new Date().getFullYear()}?view=activity`;

  it('is the summary tab of the stats area, with no period selector (the summary is all time)', () => {
    const el = setup();
    const tabs = [...el.querySelectorAll('[data-stats-tab]')];
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual(['/stats', '/stats/games', '/stats/style']);
    expect(tabs.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null, null]);
    expect(el.querySelector('[data-stats-period]')).toBeNull();
  });

  it('heads with the all-time hours (runs plus online), the first year, the yearly mean and the facts', () => {
    const el = setup();
    expect(text(el.querySelector('[data-hub-total]'))).toBe('100h');
    expect(text(el.querySelector('[data-hub-since]'))).toBe('stats.hub.hours.since');
    expect([...el.querySelectorAll('[data-hub-fact]')].map((f) => f.getAttribute('data-hub-fact'))).toEqual(['platforms']);
  });

  it('shows a dash for the total when the all-time summary fails', () => {
    const el = setup({ getSummary: () => throwError(() => new Error('down')) });
    expect(text(el.querySelector('[data-hub-total]'))).toBe('—');
  });

  it('draws a labelled column per played year, picks one on click and links to it', () => {
    const el = setup();
    const columns = [...el.querySelectorAll<HTMLButtonElement>('[data-hub-year]')];
    expect(columns.map((c) => c.getAttribute('aria-label'))).toEqual(['2024: 80 h', '2026: 12 h 30 min']);
    expect(text(el.querySelector('[data-hub-hours]')!.querySelector('[aria-hidden="true"].-mt-1'))).toBe("'24'26");
    // The current year (or the last played) starts picked.
    const picked = new Date().getFullYear() === 2024 ? 0 : 1;
    expect(columns[picked].getAttribute('aria-pressed')).toBe('true');
    columns[0].click();
    el.fixture.detectChanges();
    expect(columns[0].getAttribute('aria-pressed')).toBe('true');
    expect(text(el.querySelector('[data-hub-readout]'))).toBe('2024 · 80 h');
    expect(el.querySelector('[data-hub-view-year]')!.getAttribute('href')).toBe('/years/2024');
  });

  it('shows four indicators, each opening its page', () => {
    const el = setup();
    const kpis = [...el.querySelectorAll('[data-kpi]')];
    expect(kpis.map((k) => k.getAttribute('data-kpi-key'))).toEqual(['finish', 'toFinish', 'rating', 'streak']);
    expect(kpis.map((k) => k.getAttribute('href'))).toEqual(['/stats/style', '/stats/style', '/stats/style', ACTIVITY]);
    const value = (key: string) => text(el.querySelector(`[data-kpi-key="${key}"] [data-kpi-value]`));
    // 8 completed of 13 closed runs.
    expect(value('finish')).toBe('62%');
    expect(el.querySelector('[data-kpi-key="finish"] [data-kpi-meter]')).not.toBeNull();
    expect(value('toFinish')).toBe('stats.days');
    expect(value('rating')).toBe('7,94');
    expect(el.querySelector('[data-kpi-key="rating"] [data-kpi-value] span')!.className).toContain('text-gold');
    expect(value('streak')).toBe('stats.days');
  });

  it('shows a dash on an indicator whose data failed, keeping the others', () => {
    const el = setup({ getRatings: () => throwError(() => new Error('down')) });
    expect(text(el.querySelector('[data-kpi-key="rating"] [data-kpi-value]'))).toBe('—');
    expect(text(el.querySelector('[data-kpi-key="finish"] [data-kpi-value]'))).toBe('62%');
  });

  it('features the most played game with its cover, and lists the other number ones whole, each linking to its ranking', () => {
    const el = setup();
    const featured = el.querySelector('[data-hub-most-played]')!;
    expect(text(featured.querySelector('[data-hub-most-played-name]'))).toBe('Elden Ring');
    expect(featured.querySelector('app-game-cover')).not.toBeNull();
    const rows = [...el.querySelectorAll('[data-hub-leader-rows] [data-list-row]')];
    expect(rows.map((r) => r.getAttribute('data-row-key'))).toEqual(['bestRated', 'saga', 'genre', 'platform', 'studio', 'era']);
    expect(rows.map((r) => r.getAttribute('href'))).toEqual([
      '/stats/games?by=topRated',
      '/stats/sagas',
      '/stats/genres',
      '/stats/platforms',
      '/stats/studios',
      '/stats/eras',
    ]);
    const value = (key: string) => text(el.querySelector(`[data-row-key="${key}"] [data-row-value]`));
    const fig = (key: string) => text(el.querySelector(`[data-row-key="${key}"] [data-row-figure]`));
    expect(value('bestRated')).toBe('Witcher 3');
    expect(fig('bestRated')).toBe('9,50');
    expect(value('saga')).toBe('Zelda');
    expect(value('platform')).toBe('PlayStation 5');
    // 300 of the 400 platform hours.
    expect(fig('platform')).toBe('75%');
    expect(value('studio')).toBe('FromSoftware');
    expect(value('era')).toBe('stats.decadeLabel');
    expect(el.querySelector('[data-hub-leaders] [class*="truncate"]')).toBeNull();
  });

  it('maps the last weeks of activity with a legend and labelled ends, and the ratings with an axis and median', () => {
    const el = setup({
      getRatings: () =>
        of({ mean: 7.94, median: 8, ratedCount: 40, histogram: [{ from: 7, to: 7.5, count: 30 }, { from: 9, to: 9.5, count: 10 }] }),
    });
    const map = el.querySelector('[data-hub-activity] [role="img"]')!;
    expect(map.querySelectorAll('[data-hub-day]').length).toBe(26 * 7);
    expect(map.getAttribute('aria-label')).toBe('stats.hub.activity.aria');
    expect(text(el.querySelector('[data-hub-activity]'))).toContain('stats.hub.activity.today');
    expect(text(el.querySelector('[data-hub-activity]'))).toContain('stats.hub.activity.less');
    expect(el.querySelectorAll('[data-hub-rating-bar]').length).toBe(10);
    expect(el.querySelector('[data-hub-ratings] [role="img"]')).not.toBeNull();
    expect(text(el.querySelector('[data-hub-median]'))).toBe('stats.hub.median 8,00');
  });

  it('uses no glass, glow or watermark surfaces', () => {
    const el = setup();
    expect(el.querySelector('.card-glass, [data-hub-hero], app-stats-hero, app-stats-cover-stack, app-stats-hub-card')).toBeNull();
  });

  it('reloads the blocks when a run is saved from the "+" menu', () => {
    let mean = 7;
    const el = setup({ getRatings: () => of({ mean, ratedCount: 1, histogram: [] }) });
    mean = 9;
    el.saved$.next();
    el.fixture.detectChanges();
    expect(text(el.querySelector('[data-kpi-key="rating"] [data-kpi-value]'))).toBe('9,00');
  });
});
