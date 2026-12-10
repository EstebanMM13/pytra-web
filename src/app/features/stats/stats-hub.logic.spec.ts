import { heatWeeks, ratingColumns, yearColumns } from './stats-hub.logic';

describe('stats summary logic', () => {
  it('turns the played years into labelled columns, oldest first, scaled to the busiest', () => {
    const columns = yearColumns([
      { year: 2026, totalHours: 50, experienceCount: 1, averageRating: null },
      { year: 2014, totalHours: 100, experienceCount: 1, averageRating: null },
      { year: 2020, totalHours: 0, experienceCount: 0, averageRating: null },
    ]);
    expect(columns.map((c) => [c.year, c.label, c.height])).toEqual([
      [2014, "'14", 100],
      [2026, "'26", 50],
    ]);
  });

  it('lays the last weeks out Monday to Sunday, ending with this week and counting the active days', () => {
    // 2026-12-10 is a Thursday.
    const map = heatWeeks(
      [
        { date: '2026-12-10', hours: 2, gameCount: 1 },
        { date: '2026-12-07', hours: 0.5, gameCount: 1 },
        { date: '2026-11-01', hours: 3, gameCount: 1 },
      ],
      '2026-12-10',
      2,
    );
    expect(map.start).toBe('2026-11-30');
    expect(map.weeks.length).toBe(2);
    expect(map.weeks[1].map((d) => d?.date ?? null)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      null,
      null,
      null,
    ]);
    // 2026-11-01 is outside the two weeks.
    expect(map.activeDays).toBe(2);
    expect(map.weeks[1][3]!.level).toBeGreaterThan(0);
  });

  it('groups the ratings into whole points 1 to 10, the ones under 1 with the 1s', () => {
    const columns = ratingColumns([
      { from: 0.5, to: 1, count: 1 },
      { from: 1, to: 1.5, count: 1 },
      { from: 7, to: 7.5, count: 4 },
      { from: 10, to: 10, count: 2 },
    ]);
    expect(columns.map((c) => [c.point, c.count])).toEqual([
      [1, 2],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 0],
      [6, 0],
      [7, 4],
      [8, 0],
      [9, 0],
      [10, 2],
    ]);
    expect(columns[6].height).toBe(100);
    expect(ratingColumns([])).toEqual([]);
  });
});
