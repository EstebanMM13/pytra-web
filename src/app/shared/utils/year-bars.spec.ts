import { YearStat } from '../../core/models/stats.model';
import { yearHourBars } from './year-bars';

describe('yearHourBars', () => {
  it('puts each year\'s whole hours on the column cap, oldest year first', () => {
    const years = [
      { year: 2025, totalHours: 811.4 },
      { year: 2024, totalHours: 450.6 },
    ] as YearStat[];
    const bars = yearHourBars(years, 'es');
    expect(bars.map((b) => [b.fullLabel, b.topLabel, b.subLabel, b.link])).toEqual([
      ['2024', '451 h', undefined, '/years/2024'],
      ['2025', '811 h', undefined, '/years/2025'],
    ]);
  });
});
