import { ActivityDay, YearStat } from '../../core/models/stats.model';
import { Achievement } from '../../shared/achievements/achievements';
import { parseStatusFilter } from '../games/library.logic';
import {
  LIBRARY_LINKS,
  contextLine,
  daysSince,
  nextAchievement,
  shortList,
  weekSummary,
  yearProgress,
} from './dashboard.logic';

const day = (date: string, hours: number): ActivityDay => ({ date, hours, gameCount: 1 });
const year = (y: number, totalHours: number): YearStat => ({ year: y, totalHours, experienceCount: 1, averageRating: null });
const achievement = (id: string, current: number, target: number, rank = 0): Achievement => ({
  id,
  category: 'collection',
  tier: 'bronze',
  current,
  target,
  unlocked: current >= target,
  progress: Math.min(1, current / target),
  rank,
});

describe('daysSince', () => {
  it('counts local calendar days, never negative', () => {
    const today = new Date(2026, 11, 14, 23, 30);
    expect(daysSince('2026-12-14', today)).toBe(0);
    expect(daysSince('2026-12-10', today)).toBe(4);
    expect(daysSince('2026-12-20', today)).toBe(0);
  });
});

describe('contextLine', () => {
  it('shows the runs in progress and the year hours, each only when it has something', () => {
    expect(contextLine(5, 394)).toEqual({ playing: 5, hours: 394 });
    expect(contextLine(0, 394)).toEqual({ playing: null, hours: 394 });
    expect(contextLine(2, 0)).toEqual({ playing: 2, hours: null });
    expect(contextLine(0, 0)).toBeNull();
  });
});

describe('weekSummary', () => {
  // Monday 14 December 2026, late evening (local time).
  const monday = new Date(2026, 11, 14, 22, 0);

  it('sums the current Monday-to-Sunday week against the previous one', () => {
    const thursday = new Date(2026, 11, 17, 9, 0);
    const summary = weekSummary(
      [
        day('2026-12-06', 9), // Sunday two weeks ago: not counted
        day('2026-12-07', 2), // previous Monday
        day('2026-12-13', 3.5), // previous Sunday
        day('2026-12-14', 1),
        day('2026-12-16', 2.25),
        day('2026-12-17', 0.5),
      ],
      thursday,
    );
    expect(summary.days.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(summary.days.map((d) => d.hours)).toEqual([1, 0, 2.25, 0.5, 0, 0, 0]);
    expect(summary.total).toBe(3.75);
    expect(summary.previousTotal).toBe(5.5);
    expect(summary.active).toBe(true);
  });

  it('starts the week on Monday also on a Sunday', () => {
    const sunday = new Date(2026, 11, 20, 12, 0);
    expect(weekSummary([], sunday).days[0].date).toBe('2026-12-14');
  });

  it('is inactive without hours in the last 14 days', () => {
    expect(weekSummary([day('2026-11-30', 4)], monday).active).toBe(false);
    expect(weekSummary([day('2026-12-01', 4)], monday).active).toBe(true);
  });
});

describe('yearProgress', () => {
  it('measures the year against the best earlier year', () => {
    const p = yearProgress([year(2024, 402), year(2025, 300), year(2026, 394)], 2026);
    expect(p.hours).toBe(394);
    expect(p.best).toEqual({ year: 2024, hours: 402 });
    expect(p.remaining).toBe(8);
    expect(p.progress).toBeCloseTo(394 / 402);
    expect(p.isBest).toBe(false);
  });

  it('has no best year without earlier years with hours', () => {
    const p = yearProgress([year(2025, 0), year(2026, 120)], 2026);
    expect(p).toEqual({ year: 2026, hours: 120, best: null, progress: 0, remaining: 0, isBest: false });
    expect(yearProgress([], 2026).hours).toBe(0);
  });

  it('counts a tie as the best year, naming the most recent of tied earlier years', () => {
    const p = yearProgress([year(2023, 300), year(2024, 300), year(2026, 300)], 2026);
    expect(p.best).toEqual({ year: 2024, hours: 300 });
    expect(p.isBest).toBe(true);
    expect(p.remaining).toBe(0);
    expect(p.progress).toBe(1);
  });

  it('is the best year once passed, ignoring later years', () => {
    const p = yearProgress([year(2024, 200), year(2025, 250), year(2026, 260)], 2025);
    expect(p.best).toEqual({ year: 2024, hours: 200 });
    expect(p.isBest).toBe(true);
    expect(p.progress).toBe(1);
  });
});

describe('nextAchievement', () => {
  it('picks the locked achievement with the most progress and what it still needs', () => {
    const n = nextAchievement([
      achievement('runs10', 10, 10, 5),
      achievement('collector50', 30, 50),
      achievement('platinum5', 4, 5),
      achievement('hours500', 487.25, 500),
    ]);
    expect(n.next?.id).toBe('hours500');
    expect(n.left).toEqual({ unit: 'hours', count: 12.8 });
    expect(n.unlocked).toBe(1);
    expect(n.total).toBe(4);
  });

  it('counts whole items left for countable achievements', () => {
    const n = nextAchievement([achievement('platinum5', 3, 5), achievement('collector50', 10, 50)]);
    expect(n.next?.id).toBe('platinum5');
    expect(n.left).toEqual({ unit: 'platinums', count: 2 });
  });

  it('leaves the remainder to the description when the achievement has no unit', () => {
    const n = nextAchievement([achievement('sagaComplete', 0.6, 1)]);
    expect(n.next?.id).toBe('sagaComplete');
    expect(n.left).toBeNull();
  });

  it('has no next one when all are unlocked', () => {
    const n = nextAchievement([achievement('runs10', 10, 10), achievement('collector25', 30, 25)]);
    expect(n).toEqual({ next: null, left: null, unlocked: 2, total: 2 });
  });
});

describe('shortList', () => {
  it('keeps two names and counts the rest', () => {
    expect(shortList(['Hades'])).toEqual({ names: ['Hades'], more: 0 });
    expect(shortList(['A', 'B', 'C', 'D'])).toEqual({ names: ['A', 'B'], more: 2 });
  });
});

describe('LIBRARY_LINKS', () => {
  it('only uses status filters the library accepts from the URL', () => {
    expect(parseStatusFilter(LIBRARY_LINKS.playing.status)).toBe('EN_CURSO');
    expect(parseStatusFilter(LIBRARY_LINKS.pending.status)).toBe('PENDIENTE');
  });
});
