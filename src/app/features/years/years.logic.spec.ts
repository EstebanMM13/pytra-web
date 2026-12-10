import { YearStat, YearSummary } from '../../core/models/stats.model';
import {
  adjacentYears,
  latestYear,
  gotyCoverUrl,
  monthHourBars,
  monthHoursTrend,
  monthLabels,
  monthValueLabel,
  parseYearParam,
  yearCoverMap,
  yearHighlight,
  yearRunRole,
  ROLE_TEXT,
  yearMostPlayed,
  yearOnline,
  yearTabs,
} from './years.logic';

function summary(partial: Partial<YearSummary>): YearSummary {
  return {
    year: 2023,
    totalHours: 0,
    experienceCount: 0,
    completedCount: 0,
    abandonedCount: 0,
    averageRating: null,
    platinumCount: 0,
    fullCompletionCount: 0,
    hoursWithoutMonth: 0,
    months: [],
    experiences: [],
    goty: null,
    topRated: [],
    mostPlayed: [],
    topSagas: [],
    topGenres: [],
    surprises: [],
    disappointments: [],
    note: { summary: null, highlights: null, updatedAt: null },
    ...partial,
  };
}

function stat(year: number, totalHours: number, experienceCount: number, averageRating: number | null): YearStat {
  return { year, totalHours, experienceCount, averageRating };
}

describe('monthLabels', () => {
  it('returns 12 Spanish abbreviations by default', () => {
    const labels = monthLabels('es', 'short');
    expect(labels).toHaveLength(12);
    expect(labels[0]).toBe('Ene');
    expect(labels[11]).toBe('Dic');
  });

  it('returns initials for mobile and English names', () => {
    expect(monthLabels('es', 'initial').join('')).toBe('EFMAMJJASOND');
    expect(monthLabels('en', 'short')[7]).toBe('Aug');
    expect(monthLabels('fr', 'short')[0]).toBe('Ene');
  });
});

describe('parseYearParam / latestYear / yearTabs', () => {
  it('accepts only plausible 4-digit years', () => {
    expect(parseYearParam('2023')).toBe(2023);
    expect(parseYearParam('23')).toBeNull();
    expect(parseYearParam('abcd')).toBeNull();
    expect(parseYearParam('1500')).toBeNull();
    expect(parseYearParam(null)).toBeNull();
  });

  it('picks the most recent year', () => {
    expect(latestYear([2021, 2025, 2023])).toBe(2025);
    expect(latestYear([])).toBeNull();
  });

  it('lists tabs newest first, including the viewed year', () => {
    expect(yearTabs([2021, 2023], 2022)).toEqual([2023, 2022, 2021]);
    expect(yearTabs([2021, 2023], 2023)).toEqual([2023, 2021]);
  });
});

describe('yearHighlight', () => {
  const byYear = [stat(2021, 100, 5, 8), stat(2022, 300, 4, 7.5), stat(2023, 200, 9, 8.9)];

  it('prefers "most hours" when the year has the unique maximum', () => {
    expect(yearHighlight(summary({ year: 2022 }), byYear)).toEqual({ key: 'mostHours' });
  });

  it('falls back to most runs, then best average', () => {
    expect(yearHighlight(summary({ year: 2023 }), byYear)).toEqual({ key: 'mostRuns' });
    const ratings = [stat(2021, 100, 5, 9.1), stat(2022, 300, 9, 7.5)];
    expect(yearHighlight(summary({ year: 2021 }), ratings)).toEqual({ key: 'bestRated' });
  });

  it('ignores ties and single-year histories for comparisons', () => {
    const tied = [stat(2021, 100, 5, 8), stat(2022, 100, 5, 8)];
    expect(yearHighlight(summary({ year: 2022, completedCount: 3 }), tied)).toEqual({
      key: 'completed',
      params: { count: 3 },
    });
    expect(yearHighlight(summary({ year: 2021, platinumCount: 2 }), [stat(2021, 50, 3, 8)])).toEqual({
      key: 'platinums',
      params: { count: 2 },
    });
  });

  it('mentions the first year of the history', () => {
    const history = [stat(2019, 10, 1, 6), stat(2020, 100, 5, 8)];
    expect(yearHighlight(summary({ year: 2019 }), history)).toEqual({ key: 'firstYear' });
  });

  it('returns null for an empty year', () => {
    expect(yearHighlight(summary({ year: 2030 }), [])).toBeNull();
  });
});

describe('monthHourBars', () => {
  it('puts each month hours under its label and leaves empty months blank', () => {
    const bars = monthHourBars(
      [
        { month: 1, hours: 12.4 },
        { month: 2, hours: 0 },
        { month: 3, hours: 0.3 },
      ],
      monthLabels('es', 'short'),
    );
    expect(bars.map((b) => [b.label, b.subLabel, b.value])).toEqual([
      ['Ene', '12h', 12.4],
      ['Feb', null, 0],
      ['Mar', '<1h', 0.3],
    ]);
    expect(bars.every((b) => !b.topLabel)).toBe(true);
    expect(bars.map((b) => b.title)).toEqual(['Ene: 12h', 'Feb: 0h', 'Mar: <1h']);
  });
});

describe('monthValueLabel', () => {
  it('shows compact rounded hours and hides empty months', () => {
    expect(monthValueLabel(0)).toBe('');
    expect(monthValueLabel(-1)).toBe('');
    expect(monthValueLabel(Number.NaN)).toBe('');
    expect(monthValueLabel(0.2)).toBe('<1h');
    expect(monthValueLabel(41.6)).toBe('42h');
    expect(monthValueLabel(12)).toBe('12h');
  });
});

describe('gotyCoverUrl', () => {
  const goty = { gameId: 9, gameName: 'Hollow Knight: Silksong', avgRating: 10, experienceCount: 1, totalHours: 40 };
  const run = { gameId: 9, coverImageUrl: 'https://covers.example/from-run.jpg' } as YearSummary['experiences'][number];

  it('uses the cover sent with the GOTY even when its run is not among the year runs', () => {
    expect(gotyCoverUrl({ goty: { ...goty, coverImageUrl: 'https://covers.example/goty.jpg' }, experiences: [] })).toBe(
      'https://covers.example/goty.jpg',
    );
  });

  it('falls back to the year runs for older APIs, else null', () => {
    expect(gotyCoverUrl({ goty, experiences: [run] })).toBe('https://covers.example/from-run.jpg');
    expect(gotyCoverUrl({ goty, experiences: [] })).toBeNull();
    expect(gotyCoverUrl({ goty: null, experiences: [run] })).toBeNull();
    expect(gotyCoverUrl(null)).toBeNull();
  });
});

describe('adjacentYears', () => {
  const tabs = [2026, 2025, 2023];

  it('returns the older and newer neighbours of the viewed year', () => {
    expect(adjacentYears(tabs, 2025)).toEqual({ older: 2023, newer: 2026 });
  });

  it('has no newer year at the most recent end and no older one at the oldest', () => {
    expect(adjacentYears(tabs, 2026)).toEqual({ older: 2025, newer: null });
    expect(adjacentYears(tabs, 2023)).toEqual({ older: null, newer: 2025 });
  });

  it('returns no neighbours for a missing or unknown year', () => {
    expect(adjacentYears(tabs, null)).toEqual({ older: null, newer: null });
    expect(adjacentYears(tabs, 1999)).toEqual({ older: null, newer: null });
    expect(adjacentYears([], 2026)).toEqual({ older: null, newer: null });
  });
});

describe('yearMostPlayed', () => {
  const online = (gameId: number, gameName: string, hours: number) => ({
    gameId,
    gameName,
    coverImageUrl: null,
    hours,
    dayCount: 1,
  });

  it('merges online diary hours into the run ranking, most hours first', () => {
    const rows = yearMostPlayed(
      summary({
        mostPlayed: [
          { gameId: 1, gameName: 'Story', totalHours: 30 },
          { gameId: 2, gameName: 'Short', totalHours: 4 },
        ],
        onlineGames: [online(3, 'Arena', 12)],
      }),
    );

    expect(rows.map((r) => r.gameName)).toEqual(['Story', 'Arena', 'Short']);
    expect(rows[1]).toEqual({ gameId: 3, gameName: 'Arena', totalHours: 12, online: true });
    expect(rows[0].online).toBe(false);
  });

  it('sums a game present in both lists and keeps the top 5', () => {
    const rows = yearMostPlayed(
      summary({
        mostPlayed: [1, 2, 3, 4, 5].map((id) => ({ gameId: id, gameName: `Run ${id}`, totalHours: 10 - id })),
        onlineGames: [online(5, 'Run 5', 20), online(6, 'Arena', 1)],
      }),
    );

    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({ gameId: 5, gameName: 'Run 5', totalHours: 25, online: true });
    expect(rows.some((r) => r.gameId === 6)).toBe(false);
  });

  it('works with older APIs without online games and without a summary', () => {
    expect(yearMostPlayed(summary({ mostPlayed: [{ gameId: 1, gameName: 'Story', totalHours: 3 }] }))).toEqual([
      { gameId: 1, gameName: 'Story', totalHours: 3, online: false },
    ]);
    expect(yearMostPlayed(null)).toEqual([]);
  });
});

describe('yearOnline', () => {
  const online = (gameId: number, gameName: string, hours: number, dayCount = 1) => ({
    gameId,
    gameName,
    coverImageUrl: `${gameId}.jpg`,
    hours,
    dayCount,
  });

  it('gives the online hours, their share of the year, the run hours and the games, most hours first', () => {
    const result = yearOnline(
      summary({
        totalHours: 100,
        onlineHours: 25,
        onlineGames: [online(1, 'Small', 5, 2), online(2, 'Arena', 20, 9)],
      }),
    );

    expect(result).toEqual({
      hours: 25,
      share: 0.25,
      runHours: 75,
      games: [
        { gameId: 2, gameName: 'Arena', coverImageUrl: '2.jpg', hours: 20, dayCount: 9, width: 100 },
        { gameId: 1, gameName: 'Small', coverImageUrl: '1.jpg', hours: 5, dayCount: 2, width: 25 },
      ],
    });
  });

  it('sums the games when the total is missing and caps the share at the whole year', () => {
    const result = yearOnline(summary({ totalHours: 10, onlineGames: [online(1, 'Arena', 12)] }));

    expect(result?.hours).toBe(12);
    expect(result?.share).toBe(1);
    expect(result?.runHours).toBe(0);
  });

  it('is null without online play, on older APIs and without a summary', () => {
    expect(yearOnline(summary({ totalHours: 40, onlineHours: 0, onlineGames: [] }))).toBeNull();
    expect(yearOnline(summary({ totalHours: 40 }))).toBeNull();
    expect(yearOnline(null)).toBeNull();
  });
});

describe('yearCoverMap', () => {
  const run = (gameId: number, coverImageUrl: string | null) =>
    ({ gameId, coverImageUrl }) as YearSummary['experiences'][number];

  it('finds covers for games whose rows carry none, from the GOTY, top rated, runs and online games', () => {
    const covers = yearCoverMap(
      summary({
        goty: { gameId: 1, gameName: 'Goty', avgRating: 10, experienceCount: 1, totalHours: 40, coverImageUrl: 'goty.jpg' },
        topRated: [{ gameId: 2, gameName: 'Top', avgRating: 9, experienceCount: 1, totalHours: 10, coverImageUrl: 'top.jpg' }],
        experiences: [run(1, 'run-1.jpg'), run(3, null), run(3, 'run-3.jpg')],
        onlineGames: [{ gameId: 4, gameName: 'Arena', coverImageUrl: 'arena.jpg', hours: 5, dayCount: 2 }],
      }),
    );

    expect(covers.get(1)).toBe('goty.jpg');
    expect(covers.get(2)).toBe('top.jpg');
    expect(covers.get(3)).toBe('run-3.jpg');
    expect(covers.get(4)).toBe('arena.jpg');
    expect(covers.has(5)).toBe(false);
  });

  it('works with older APIs (no covers on rankings, no online games) and without a summary', () => {
    const covers = yearCoverMap(summary({ topRated: [{ gameId: 2, gameName: 'Top', avgRating: 9, experienceCount: 1, totalHours: 1 }] }));
    expect(covers.size).toBe(0);
    expect(yearCoverMap(null).size).toBe(0);
  });
});

describe('monthHoursTrend', () => {
  it('lists the hours January first', () => {
    expect(monthHoursTrend([{ month: 2, hours: 5 }, { month: 1, hours: 0 }, { month: 3, hours: 2.5 }])).toEqual([0, 5, 2.5]);
  });

  it('is null when no month has hours', () => {
    expect(monthHoursTrend([{ month: 1, hours: 0 }, { month: 2, hours: 0 }])).toBeNull();
    expect(monthHoursTrend([])).toBeNull();
  });
});

describe('yearRunRole', () => {
  it('gives a tried run its own role and sky blue text, also from an older API without roles', () => {
    expect(yearRunRole({ status: 'PROBADO' })).toBe('TRIED');
    expect(yearRunRole({ status: 'PROBADO', yearRole: 'TRIED' })).toBe('TRIED');
    expect(ROLE_TEXT.TRIED).toBe('text-tried');
  });
});
