import { YearStat } from '../../core/models/stats.model';
import { recentBars } from '../ui/recent-bar-chart';
import { yearHourBars } from './year-bars';

const stat = (year: number, totalHours: number) => ({ year, totalHours }) as YearStat;

describe('yearHourBars', () => {
  it('opens the stats summary of each year, oldest first', () => {
    const bars = yearHourBars([stat(2025, 10), stat(2024, 20)], 'es-ES');
    expect(bars.map((b) => [b.key, b.link, b.queryParams])).toEqual([
      [2024, '/stats', { year: 2024 }],
      [2025, '/stats', { year: 2025 }],
    ]);
  });

  it('highlights the best year of the whole history, even when the recent bars leave it out', () => {
    const hours = [500, 10, 20, 30, 40, 50];
    const bars = yearHourBars(hours.map((h, i) => stat(2019 + i, h)), 'es-ES');
    expect(bars.map((b) => b.highlight)).toEqual([true, false, false, false, false, false]);
    expect(recentBars(bars).some((b) => b.highlight)).toBe(false);
  });
});
