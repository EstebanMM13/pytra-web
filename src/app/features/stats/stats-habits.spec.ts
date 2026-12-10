import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { CompletionStats } from '../../core/models/stats.model';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsHabits } from './stats-habits';
import { formatHours } from '../../shared/pipes/hours.pipe';

const data: CompletionStats = {
  year: 2025,
  completedCount: 12,
  abandonedCount: 3,
  triedCount: 5,
  triedAverageHours: 1.5,
  replayCount: 1,
  timeToFinish: {
    sampleSize: 9,
    averageDays: 40.4,
    medianDays: 21.5,
    fastest: { experienceId: 7, gameId: 3, gameName: 'Celeste', runLabel: 'Run 1', days: 2 },
    slowest: { experienceId: 8, gameId: 4, gameName: 'Elden Ring', runLabel: 'NG+', days: 400 },
    buckets: ['0-7', '8-30', '31-90', '91-180', '181-365', '366+'].map((label, i) => ({
      label,
      minDays: i,
      maxDays: null,
      count: i,
    })),
  },
  abandonmentByGenre: [
    { genreId: 1, genreName: 'RPG', completedCount: 6, abandonedCount: 2, abandonmentRate: 0.25 },
    { genreId: 2, genreName: 'PUZZLE', completedCount: 1, abandonedCount: 1, abandonmentRate: 0.5 },
  ],
  hoursBuckets: ['<10', '10-30', '30-60', '60+'].map((label, i) => ({
    label,
    minHours: i,
    maxHours: null,
    runCount: 2,
    ratedCount: i === 3 ? 0 : 2,
    averageRating: i === 3 ? null : 7 + i,
  })),
};

describe('Stats habits block', () => {
  function setup(stats: CompletionStats = data) {
    TestBed.configureTestingModule({
      imports: [StatsHabits],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: GameService, useValue: { findAll: () => of([{ id: 3, name: 'Celeste', coverImageUrl: 'celeste.jpg', totalHours: 9 }]) } },
        { provide: StatsService, useValue: { getCompletion: () => of(stats) } },
      ],
    });
    const fixture = TestBed.createComponent(StatsHabits);
    fixture.componentRef.setInput('year', 2025);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('links the fastest and slowest runs to their run block', () => {
    const el = setup();
    expect(el.querySelector('[data-run-extreme="fastest"]')!.getAttribute('href')).toBe('/games/3/experiences/7');
    expect(el.querySelector('[data-run-extreme="slowest"]')!.getAttribute('href')).toBe('/games/4/experiences/8');
    // The library has Celeste's cover (blurred behind its card), not Elden Ring's; both show the days pill.
    expect(el.querySelector('[data-run-extreme="fastest"] img[src="celeste.jpg"]')).not.toBeNull();
    expect(el.querySelector('[data-run-extreme="slowest"] img[src="celeste.jpg"]')).toBeNull();
    expect(el.querySelectorAll('[data-run-days]')).toHaveLength(2);
  });

  it('gives the hours of a run finished the day it started, or under a day when they are unknown', () => {
    const { fastest, slowest } = data.timeToFinish;
    const pill = (hours?: number) => {
      const el = setup({ ...data, timeToFinish: { ...data.timeToFinish, fastest: { ...fastest!, days: 0, hours }, slowest } });
      const text = [...el.querySelectorAll('[data-run-days]')].map((p) => p.textContent!.trim());
      TestBed.resetTestingModule();
      return text;
    };
    expect(pill(0.75)).toEqual(['45 min', 'stats.days']);
    expect(pill(3.5)[0]).toBe('3 h 30 min');
    for (const hours of [undefined, 0, 40]) expect(pill(hours)[0]).toBe('stats.habits.underOneDay');
  });

  it('hides genres with too few runs and says so', () => {
    const el = setup();
    expect(el.querySelectorAll('[data-abandonment] [data-bar-row]')).toHaveLength(1);
    expect(el.querySelector('[data-hidden-genres]')).not.toBeNull();
  });

  it('rings the finish rate with the counts beside it', () => {
    const el = setup();
    // 12 completed of 20 (3 abandoned, 5 tried): 60%, the ring in three arcs.
    expect(el.querySelector('[data-finish-rate]')!.textContent).toContain('60');
    expect(el.querySelectorAll('[data-habits-hero] [data-donut-arc]')).toHaveLength(3);
    expect(el.querySelector('[data-habit-count="abandoned"] dd')!.textContent!.trim()).toBe('3');
    expect(el.querySelector('[data-habit-count="tried"] dd')!.textContent!.trim()).toBe('5');
    // The hours a game gets before being left as tried.
    expect(el.querySelector('[data-habit-count="triedHours"] dt')!.textContent).toContain('stats.habits.triedHours');
    expect(el.querySelector('[data-habit-count="triedHours"] dd')!.textContent!.trim()).toBe(formatHours(1.5, 'es'));
  });

  it('shows the six day buckets as columns and the four length buckets', () => {
    const el = setup();
    expect(el.querySelectorAll('[data-day-buckets] [data-column]')).toHaveLength(6);
    expect(el.querySelector('[data-median]')).not.toBeNull();
    expect(el.querySelectorAll('[data-hours-buckets] [data-bar-row]')).toHaveLength(4);
  });

  it('links buckets and genres to the library, within the picked year', () => {
    const el = setup();
    // The empty first day bucket (0 runs) has no link.
    const days = [...el.querySelectorAll('[data-day-buckets] a')].map((a) => a.getAttribute('href'));
    expect(days).toHaveLength(5);
    expect(days[0]).toBe('/games?year=2025&days=1-');
    expect(el.querySelector('[data-hours-buckets] a')!.getAttribute('href')).toBe('/games?year=2025&hours=0-');
    expect(el.querySelector('[data-abandonment] a')!.getAttribute('href')).toBe('/games?genre=1&year=2025');
  });

  it('leaves the median out without one, still drawing the buckets and the ring', () => {
    const el = setup({ ...data, timeToFinish: { ...data.timeToFinish, medianDays: null, averageDays: null } });
    expect(el.querySelector('[data-median]')).toBeNull();
    expect(el.querySelectorAll('[data-day-buckets] [data-column]')).toHaveLength(6);
    expect(el.querySelector('[data-finish-rate]')!.textContent).toContain('60');
  });

  it('leaves the mean hours of tried runs out without any (or from an older API)', () => {
    const el = setup({ ...data, triedCount: 0, triedAverageHours: null });
    expect(el.querySelector('[data-habit-count="triedHours"]')).toBeNull();
  });

  it('shows an empty ring and a dash before any completed or abandoned run', () => {
    const el = setup({ ...data, completedCount: 0, abandonedCount: 0, triedCount: 0 });
    expect(el.querySelector('[data-finish-rate]')!.textContent!.trim()).toBe('—');
    expect(el.querySelectorAll('[data-habits-hero] [data-donut-arc]')).toHaveLength(0);
  });
});
