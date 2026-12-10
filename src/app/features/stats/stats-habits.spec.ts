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

const ranges: [number, number | null][] = [[0, 7], [8, 30], [31, 90], [91, 180], [181, 365], [366, null]];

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
    buckets: ranges.map(([minDays, maxDays], i) => ({
      label: maxDays === null ? `${minDays}+` : `${minDays}-${maxDays}`,
      minDays,
      maxDays,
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

  const text = (node: Element | null) => node!.textContent!.replace(/\s+/g, '');

  afterEach(() => TestBed.resetTestingModule());

  it('stacks how runs end in one labelled bar, with the counts and shares below', () => {
    const el = setup();
    const bar = el.querySelector('[data-outcome-bar]')!;
    expect(bar.getAttribute('role')).toBe('img');
    expect(bar.getAttribute('aria-label')).toContain('stats.habits.completed: 12');
    // 12 completed, 3 abandoned and 5 tried of 20.
    const widths = [...bar.querySelectorAll<HTMLElement>('[data-outcome-segment]')].map((s) => s.style.width);
    expect(widths).toEqual(['60%', '15%', '25%']);
    expect(text(el.querySelector('[data-outcome="completed"]'))).toContain('12');
    expect(text(el.querySelector('[data-outcome="completed"]'))).toContain('60');
    expect(text(el.querySelector('[data-outcome="abandoned"]'))).toContain('15');
    expect(text(el.querySelector('[data-outcome="tried"]'))).toContain('25');
    expect(el.querySelector('[data-closed-runs]')!.textContent).toContain('stats.habits.closedRuns');
  });

  it('puts the replays and the mean hours before leaving a game beside the bar', () => {
    const el = setup();
    expect(text(el.querySelector('[data-habit-count="replays"] dd'))).toBe('1');
    expect(el.querySelector('[data-habit-count="triedHours"] dt')!.textContent).toContain('stats.habits.triedHours');
    expect(text(el.querySelector('[data-habit-count="triedHours"] dd'))).toBe(formatHours(1.5, 'es').replace(/\s+/g, ''));
  });

  it('leaves the mean hours of tried runs out without any (or from an older API)', () => {
    const el = setup({ ...data, triedCount: 0, triedAverageHours: null });
    expect(el.querySelector('[data-habit-count="triedHours"]')).toBeNull();
  });

  it('draws an empty bar and dashes before any closed run', () => {
    const el = setup({ ...data, completedCount: 0, abandonedCount: 0, triedCount: 0 });
    expect(el.querySelectorAll('[data-outcome-segment]')).toHaveLength(0);
    expect(el.querySelector('[data-outcome="completed"]')!.textContent).toContain('—');
  });

  it('links the fastest and slowest runs to their run block, as rows with a small cover', () => {
    const el = setup();
    expect(el.querySelector('[data-run-extreme="fastest"] a')!.getAttribute('href')).toBe('/games/3/experiences/7');
    expect(el.querySelector('[data-run-extreme="slowest"] a')!.getAttribute('href')).toBe('/games/4/experiences/8');
    expect(el.querySelector('[data-run-extreme="fastest"] img[src="celeste.jpg"]')).not.toBeNull();
    expect(el.querySelector('[data-run-extreme="fastest"] [data-row-detail]')!.textContent).toContain('Run 1');
    expect(el.querySelectorAll('[data-run-extreme] [data-row-figure]')).toHaveLength(2);
  });

  it('gives the hours of a run finished the day it started, or under a day when they are unknown', () => {
    const { fastest, slowest } = data.timeToFinish;
    const figures = (hours?: number) => {
      const el = setup({ ...data, timeToFinish: { ...data.timeToFinish, fastest: { ...fastest!, days: 0, hours }, slowest } });
      const all = [...el.querySelectorAll('[data-run-extreme] [data-row-figure]')].map((f) => text(f));
      TestBed.resetTestingModule();
      return all;
    };
    expect(figures(0.75)).toEqual(['45min', 'stats.days']);
    expect(figures(3.5)[0]).toBe('3h30min');
    for (const hours of [undefined, 0, 40]) expect(figures(hours)[0]).toBe('stats.habits.underOneDay');
  });

  it('draws the six day buckets with their count on top, the median one highlighted', () => {
    const el = setup();
    const columns = el.querySelectorAll('[data-day-buckets] [data-column]');
    expect(columns).toHaveLength(6);
    expect([...el.querySelectorAll('[data-day-buckets] [data-column-count]')].map((c) => c.textContent!.trim())).toEqual(
      ['0', '1', '2', '3', '4', '5'],
    );
    // A median of 21.5 days falls in 8-30.
    const median = el.querySelectorAll('[data-column-median]');
    expect(median).toHaveLength(1);
    expect(columns[1].hasAttribute('data-column-median')).toBe(true);
    expect(el.querySelector('[data-median]')!.textContent).toContain('stats.habits.medianShort');
    expect(el.querySelector('[data-median]')!.textContent).toContain('40');
  });

  it('leaves the median out without one, still drawing the buckets', () => {
    const el = setup({ ...data, timeToFinish: { ...data.timeToFinish, medianDays: null, averageDays: null } });
    expect(el.querySelector('[data-median]')).toBeNull();
    expect(el.querySelector('[data-column-median]')).toBeNull();
    expect(el.querySelectorAll('[data-day-buckets] [data-column]')).toHaveLength(6);
  });

  it('hides genres with too few runs and says so', () => {
    const el = setup();
    expect(el.querySelectorAll('[data-abandonment] [data-bar-row]')).toHaveLength(1);
    expect(el.querySelector('[data-hidden-genres]')).not.toBeNull();
  });

  it('rates the four length buckets and says when longer runs are rated higher', () => {
    const el = setup();
    expect(el.querySelectorAll('[data-hours-buckets] [data-bar-row]')).toHaveLength(4);
    expect(el.querySelector('[data-hours-trend]')!.textContent).toContain('stats.habits.trend.longer');
  });

  it('says no trend when the ratings do not move one way', () => {
    const hoursBuckets = data.hoursBuckets.map((b, i) => ({ ...b, averageRating: [8, 7, 8, null][i] }));
    expect(setup({ ...data, hoursBuckets }).querySelector('[data-hours-trend]')).toBeNull();
  });

  it('links buckets and genres to the library, within the picked year', () => {
    const el = setup();
    // The empty first day bucket (0 runs) has no link.
    const days = [...el.querySelectorAll('[data-day-buckets] a')].map((a) => a.getAttribute('href'));
    expect(days).toHaveLength(5);
    expect(days[0]).toBe('/games?year=2025&days=8-30');
    expect(el.querySelector('[data-hours-buckets] a')!.getAttribute('href')).toBe('/games?year=2025&hours=0-');
    expect(el.querySelector('[data-abandonment] a')!.getAttribute('href')).toBe('/games?genre=1&year=2025');
  });
});
