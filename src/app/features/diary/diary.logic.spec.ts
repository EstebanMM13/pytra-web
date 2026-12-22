import { HttpErrorResponse } from '@angular/common/http';
import { DiaryDay } from '../../core/models/diary.model';
import { Game } from '../../core/models/game.model';
import { InProgressExperience } from '../../core/models/stats.model';
import {
  buildMonthGrid,
  dlcFamilies,
  diaryGameParam,
  draftForGame,
  presetGameRow,
  draftFromDay,
  draftTotal,
  gridRange,
  intensityLevel,
  lastLoggedDate,
  levelRanges,
  longDayLabel,
  MONTH_GAME_COLORS,
  monthSummary,
  diaryMonthParam,
  isValidDiaryDate,
  monthOf,
  monthTotal,
  parseDiaryHours,
  platformErrorIndexes,
  playingNowGames,
  runErrorIndexes,
  searchLibrary,
  shiftMonth,
  switchDraftGame,
  toDayRequest,
} from './diary.logic';

function day(date: string, totalHours: number, games = 1): DiaryDay {
  return {
    date,
    note: null,
    totalHours,
    games: Array.from({ length: games }, (_, i) => ({
      gameId: i + 1,
      gameName: `Game ${i + 1}`,
      coverImageUrl: null,
      experienceId: null,
      runLabel: null,
      hours: totalHours / games,
      note: null,
      countsHours: true,
      synced: false,
    })),
  };
}

function game(id: number, name: string, extra: Partial<Game> = {}): Game {
  return {
    id,
    name,
    developer: null,
    publisher: null,
    releaseDate: null,
    category: 'SINGLEPLAYER',
    sagaId: null,
    sagaName: null,
    coverImageUrl: null,
    reviewStatus: 'CONFIRMED',
    genres: [],
    updatedAt: '',
    ...extra,
  };
}

describe('intensity levels', () => {
  it('buckets the day total: nothing, under 2 h, under 3.5 h, under 5 h, 5 h or more', () => {
    expect([0, -1, null, 0.5, 1.99, 2, 3, 3.49, 3.5, 4.5, 4.99, 5, 6, 14].map((h) => intensityLevel(h))).toEqual([
      0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4,
    ]);
  });

  it('describes each level as an hour range for the legend', () => {
    expect(levelRanges()).toEqual([
      { level: 0, min: null, max: null },
      { level: 1, min: null, max: 2 },
      { level: 2, min: 2, max: 3.5 },
      { level: 3, min: 3.5, max: 5 },
      { level: 4, min: 5, max: null },
    ]);
  });
});

describe('diaryMonthParam', () => {
  it('reads a YYYY-MM month within the diary dates, null otherwise', () => {
    expect(diaryMonthParam('2025-03')).toEqual({ year: 2025, month: 3 });
    expect(diaryMonthParam('2025-13')).toBeNull();
    expect(diaryMonthParam('2025-3')).toBeNull();
    expect(diaryMonthParam('1800-01')).toBeNull();
    expect(diaryMonthParam('9999-01')).toBeNull();
    expect(diaryMonthParam(null)).toBeNull();
  });
});

describe('month calendar', () => {
  it('spans only the Monday-first weeks the month needs', () => {
    // October 2026 starts on a Thursday: 5 weeks.
    expect(gridRange(2026, 10)).toEqual({ from: '2026-09-28', to: '2026-11-01' });
    // February 2027 starts on a Monday and has 28 days: exactly 4 weeks, no leading or trailing days.
    expect(gridRange(2027, 2)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    // March 2026 starts on a Sunday and has 31 days: 6 weeks.
    expect(gridRange(2026, 3)).toEqual({ from: '2026-02-23', to: '2026-04-05' });
  });

  it('builds 4 weeks for a February starting on Monday and 6 for a 31-day month starting on Sunday', () => {
    const february = buildMonthGrid(2027, 2, [], '2027-02-10', '2027-02-11');
    expect(february).toHaveLength(4);
    expect(february.flat().every((c) => c.inMonth)).toBe(true);
    const march = buildMonthGrid(2026, 3, [], '2026-03-10', '2026-03-11');
    expect(march).toHaveLength(6);
    expect(march[0][6]).toMatchObject({ date: '2026-03-01', inMonth: true });
    expect(march[5][1]).toMatchObject({ date: '2026-03-31', inMonth: true });
    // The grid and the range asked to the API are the same days.
    const cells = march.flat();
    expect({ from: cells[0].date, to: cells[cells.length - 1].date }).toEqual(gridRange(2026, 3));
  });

  it('lists the games of each day, most played first', () => {
    const entry: DiaryDay = {
      ...day('2026-10-18', 6, 3),
      games: day('2026-10-18', 6, 3).games.map((g, i) => ({ ...g, hours: [1, 3, 2][i], coverImageUrl: `c${i + 1}` })),
    };
    const cell = buildMonthGrid(2026, 10, [entry], '2026-10-24', '2026-10-25')
      .flat()
      .find((c) => c.date === '2026-10-18')!;
    expect(cell.games).toEqual([
      { gameId: 2, gameName: 'Game 2', coverImageUrl: 'c2' },
      { gameId: 3, gameName: 'Game 3', coverImageUrl: 'c3' },
      { gameId: 1, gameName: 'Game 1', coverImageUrl: 'c1' },
    ]);
  });

  it('labels a day in full for screen readers', () => {
    expect(longDayLabel('2026-10-18', 'es-ES')).toBe('domingo, 18 de octubre');
    expect(longDayLabel('2026-10-18', 'en-US')).toBe('Sunday, October 18');
  });

  it('marks the month, today, entries and days past tomorrow', () => {
    const weeks = buildMonthGrid(
      2026,
      10,
      [day('2026-10-03', 2.5, 2), day('2026-09-30', 7)],
      '2026-10-24',
      '2026-10-25',
    );
    const cells = weeks.flat();
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);

    const byDate = (date: string) => cells.find((c) => c.date === date)!;
    expect(byDate('2026-09-30')).toMatchObject({
      inMonth: false,
      hours: 7,
      level: 4,
      hasEntry: true,
    });
    expect(byDate('2026-10-03')).toMatchObject({
      inMonth: true,
      day: 3,
      hours: 2.5,
      level: 2,
      gameCount: 2,
    });
    expect(byDate('2026-10-24')).toMatchObject({
      isToday: true,
      disabled: false,
      hasEntry: false,
      level: 0,
    });
    expect(byDate('2026-10-25').disabled).toBe(false);
    expect(byDate('2026-10-26').disabled).toBe(true);
  });

  it('totals only the shown month and moves across years', () => {
    expect(
      monthTotal([day('2026-09-30', 7), day('2026-10-01', 1.25), day('2026-10-02', 0.5)], 2026, 10),
    ).toBe(1.75);
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthOf('2026-10-24')).toEqual({ year: 2026, month: 10 });
    expect(monthOf('2026-13-01')).toBeNull();
    expect(monthOf('nope')).toBeNull();
  });

  describe('month summary', () => {
    function played(date: string, lines: [number, string, number][]): DiaryDay {
      return {
        date,
        note: null,
        totalHours: lines.reduce((sum, [, , h]) => sum + h, 0),
        games: lines.map(([gameId, gameName, hours]) => ({
          gameId,
          gameName,
          coverImageUrl: `cover-${gameId}`,
          experienceId: null,
          runLabel: null,
          hours,
          note: null,
          countsHours: true,
          synced: false,
        })),
      };
    }

    it('sums the hours and the days played of the month only, out of its days', () => {
      const summary = monthSummary(
        [
          played('2026-09-30', [[1, 'Hades', 9]]),
          played('2026-10-01', [[1, 'Hades', 2]]),
          played('2026-10-02', [[2, 'Celeste', 1.5]]),
          { date: '2026-10-03', note: 'Only a note', totalHours: 0, games: [] },
        ],
        2026,
        10,
      );
      expect(summary.hours).toBe(3.5);
      expect(summary.playedDays).toBe(2);
      expect(summary.daysInMonth).toBe(31);
      expect(monthSummary([], 2027, 2).daysInMonth).toBe(28);
    });

    it('names the most played game with its cover and hours', () => {
      const summary = monthSummary(
        [
          played('2026-10-01', [[1, 'Hades', 2], [2, 'Celeste', 1]]),
          played('2026-10-02', [[2, 'Celeste', 2.5]]),
        ],
        2026,
        10,
      );
      expect(summary.topGame).toEqual(
        expect.objectContaining({ gameId: 2, gameName: 'Celeste', coverImageUrl: 'cover-2', hours: 3.5 }),
      );
      expect(monthSummary([], 2026, 10).topGame).toBeNull();
    });

    it('splits the hours among the five most played games with their colour and the rest as others', () => {
      const lines: [number, string, number][] = [
        [1, 'A', 7],
        [2, 'B', 6],
        [3, 'C', 5],
        [4, 'D', 4],
        [5, 'E', 3],
        [6, 'F', 2],
        [7, 'G', 1],
      ];
      const summary = monthSummary([played('2026-10-05', lines)], 2026, 10);
      expect(summary.split.map((s) => [s.gameId, s.hours, s.color])).toEqual([
        [1, 7, MONTH_GAME_COLORS[0]],
        [2, 6, MONTH_GAME_COLORS[1]],
        [3, 5, MONTH_GAME_COLORS[2]],
        [4, 4, MONTH_GAME_COLORS[3]],
        [5, 3, MONTH_GAME_COLORS[4]],
        [null, 3, summary.othersColor],
      ]);
      expect(summary.colorOf(1)).toBe(MONTH_GAME_COLORS[0]);
      expect(summary.colorOf(7)).toBe(summary.othersColor);
    });

    it('leaves out the others share when five games or fewer were played', () => {
      const summary = monthSummary([played('2026-10-05', [[1, 'A', 1], [2, 'B', 2]])], 2026, 10);
      expect(summary.split.map((s) => s.gameId)).toEqual([2, 1]);
    });

    it('finds the latest logged day', () => {
      expect(lastLoggedDate([day('2026-09-02', 1), day('2026-09-28', 2), day('2026-09-10', 1)])).toBe('2026-09-28');
      expect(lastLoggedDate([])).toBeNull();
    });
  });

  it('accepts diary dates from 1970 to tomorrow', () => {
    expect(isValidDiaryDate('2026-10-25', '2026-10-25')).toBe(true);
    expect(isValidDiaryDate('2026-10-26', '2026-10-25')).toBe(false);
    expect(isValidDiaryDate('1969-12-31', '2026-10-25')).toBe(false);
    expect(isValidDiaryDate('24/10/2026', '2026-10-25')).toBe(false);
    expect(isValidDiaryDate(null)).toBe(false);
  });
});

describe('diary hours', () => {
  it('takes more than 0 and up to 24 hours with two decimals, comma or dot', () => {
    expect(parseDiaryHours('1,5')).toBe(1.5);
    expect(parseDiaryHours('0.25')).toBe(0.25);
    expect(parseDiaryHours('24')).toBe(24);
    for (const text of ['', '0', '-1', '24,5', '1,255', 'abc']) {
      expect(parseDiaryHours(text)).toBeNull();
    }
  });
});

describe('day editor payload', () => {
  it('maps the rows to the PUT body, sending the run only when chosen', () => {
    const rows = [
      { ...draftForGame(game(1, 'Hades')), hoursText: '1,5', note: '  Boss  ' },
      { ...draftForGame(game(2, 'Apex', { category: 'ONLINE' })), hoursText: '2', experienceId: 9 },
    ];

    expect(toDayRequest('  Good day ', rows)).toEqual({
      ok: true,
      request: {
        note: 'Good day',
        games: [
          { gameId: 1, hours: 1.5, note: 'Boss' },
          { gameId: 2, experienceId: 9, hours: 2, note: null },
        ],
      },
    });
    expect(draftTotal(rows)).toBe(3.5);
  });

  it('reports the rows with invalid hours and sends nothing', () => {
    const rows = [
      { ...draftForGame(game(1, 'Hades')), hoursText: '1' },
      { ...draftForGame(game(2, 'Celeste')), hoursText: '' },
      { ...draftForGame(game(3, 'Tunic')), hoursText: '30' },
    ];
    expect(toDayRequest('', rows)).toEqual({ ok: false, invalid: [1, 2] });
  });

  it('an empty day sends no note and no games (the API deletes it)', () => {
    expect(toDayRequest('   ', [])).toEqual({ ok: true, request: { note: null, games: [] } });
  });

  it('builds the rows of a saved day, completing the category from the library', () => {
    const saved: DiaryDay = {
      date: '2026-10-24',
      note: 'n',
      totalHours: 1.5,
      games: [
        {
          gameId: 2,
          gameName: 'Apex',
          coverImageUrl: null,
          experienceId: null,
          runLabel: null,
          hours: 1.5,
          note: null,
          countsHours: false,
          synced: true,
        },
      ],
    };
    expect(draftFromDay(saved, [game(2, 'Apex', { category: 'ONLINE' })], 'es')).toEqual([
      {
        gameId: 2,
        gameName: 'Apex',
        coverImageUrl: null,
        category: 'ONLINE',
        experienceId: null,
        runLabel: null,
        hoursText: '1,5',
        note: '',
        synced: true,
        platformId: null,
        online: false,
        autoSynced: false,
        outsideSync: false,
      },
    ]);
  });

  it('reads the rows the API could not place on a run', () => {
    const error = (message: string, fieldErrors: Record<string, string>) =>
      new HttpErrorResponse({ status: 400, error: { message, fieldErrors } });

    expect(
      runErrorIndexes(
        error('DIARY_RUN_REQUIRED', {
          'games[2].experienceId': 'DIARY_RUN_REQUIRED',
          'games[0].experienceId': 'INVALID_DIARY_RUN',
        }),
      ),
    ).toEqual([0, 2]);
    expect(runErrorIndexes(error('Validation failed', { 'games[0].hours': 'x' }))).toBeNull();
    expect(runErrorIndexes(new HttpErrorResponse({ status: 500 }))).toBeNull();
    expect(runErrorIndexes(new Error('x'))).toBeNull();
  });
});

describe('game picker', () => {
  const library = [
    game(1, 'Pokémon Escarlata'),
    game(2, 'Hades'),
    game(3, 'Hades II'),
    game(4, 'Pending', { reviewStatus: 'PENDING_REVIEW' }),
  ];

  it('searches names ignoring accents and case, without picked or pending games', () => {
    expect(searchLibrary(library, 'pokemon', new Set()).map((g) => g.id)).toEqual([1]);
    expect(searchLibrary(library, 'HADES', new Set([2])).map((g) => g.id)).toEqual([3]);
    expect(searchLibrary(library, 'pend', new Set())).toEqual([]);
    expect(searchLibrary(library, '  ', new Set())).toEqual([]);
  });

  it('offers one "playing now" chip per game not yet in the day', () => {
    const run = (experienceId: number, gameId: number): InProgressExperience =>
      ({
        experienceId,
        gameId,
        gameName: `G${gameId}`,
        coverImageUrl: null,
      }) as InProgressExperience;
    expect(playingNowGames([run(10, 1), run(11, 1), run(12, 2), run(13, 3)], new Set([3]))).toEqual(
      [
        { id: 1, name: 'G1', coverImageUrl: null },
        { id: 2, name: 'G2', coverImageUrl: null },
      ],
    );
  });
});

describe('online platform of a diary line', () => {
  const online = { id: 2, name: 'Apex', coverImageUrl: null, category: 'ONLINE' as const };

  it('keeps the saved platform in the editor row and sends it back', () => {
    const saved: DiaryDay = {
      date: '2026-10-20',
      note: null,
      totalHours: 2,
      games: [
        {
          gameId: 2,
          gameName: 'Apex',
          coverImageUrl: null,
          experienceId: null,
          runLabel: null,
          hours: 2,
          note: null,
          countsHours: true,
          synced: false,
          platformId: 5,
        },
      ],
    };
    const [row] = draftFromDay(saved, [], 'es');
    expect(row.platformId).toBe(5);
    const result = toDayRequest('', [row]);
    expect(result.ok && result.request.games[0].platformId).toBe(5);
  });

  it('starts new rows without platform and leaves it out of the request', () => {
    const row = { ...draftForGame(online), hoursText: '1' };
    expect(row.platformId).toBeNull();
    const result = toDayRequest('', [row]);
    expect(result.ok && 'platformId' in result.request.games[0]).toBe(false);
  });

  it('reads the rows the API needs a platform for', () => {
    const error = (message: string, fieldErrors: Record<string, string>) =>
      new HttpErrorResponse({ status: 400, error: { message, fieldErrors } });
    expect(
      platformErrorIndexes(
        error('DIARY_PLATFORM_REQUIRED', {
          'games[1].platformId': 'DIARY_PLATFORM_REQUIRED',
          'games[0].platformId': 'INVALID_PLATFORM',
        }),
      ),
    ).toEqual([0, 1]);
    expect(platformErrorIndexes(error('DIARY_RUN_REQUIRED', { 'games[0].experienceId': 'x' }))).toBeNull();
  });
});

describe('base game or DLC of a diary line', () => {
  const library = [
    game(1, 'Elden Ring'),
    game(2, 'Shadow of the Erdtree', { parentGameId: 1, releaseDate: '2024-06-21' }),
    game(3, 'Elden Ring Nightreign Pack', { parentGameId: 1, releaseDate: '2023-01-01' }),
    game(4, 'Pending DLC', { parentGameId: 1, reviewStatus: 'PENDING_REVIEW' }),
    game(5, 'Hades'),
  ];
  const playing = [
    { experienceId: 20, gameId: 2, runLabel: 'Run DLC', gameName: 'Shadow of the Erdtree', coverImageUrl: null },
    { experienceId: 50, gameId: 5, runLabel: 'Run 1', gameName: 'Hades', coverImageUrl: null },
    { experienceId: 51, gameId: 5, runLabel: 'Run 2', gameName: 'Hades', coverImageUrl: null },
  ] as InProgressExperience[];

  it('offers the base game and its confirmed DLCs, in release order, for each of them', () => {
    const families = dlcFamilies(library);
    expect(families.get(1)?.map((g) => g.id)).toEqual([1, 3, 2]);
    expect(families.get(2)?.map((g) => g.id)).toEqual([1, 3, 2]);
    expect(families.has(4)).toBe(false);
    expect(families.has(5)).toBe(false);
  });

  it('moves a sync-written base line to the DLC, keeping hours and note, on its only run being played', () => {
    const synced = {
      ...draftForGame(library[0], '2'),
      note: 'Boss',
      experienceId: 10,
      runLabel: 'Run 1',
      synced: true,
      autoSynced: true,
    };
    const [row] = switchDraftGame([synced], 0, library[1], playing, 'es');
    expect(row).toEqual({
      ...draftForGame(library[1], '2'),
      note: 'Boss',
      experienceId: 20,
      runLabel: 'Run DLC',
    });
  });

  it('leaves the run to choose when the game has none or several being played', () => {
    const [toBase] = switchDraftGame([draftForGame(library[1], '1')], 0, library[0], playing, 'es');
    expect(toBase.experienceId).toBeNull();
    const [several] = switchDraftGame([draftForGame(library[1], '1')], 0, library[4], playing, 'es');
    expect(several.experienceId).toBeNull();
  });

  it('adds the hours to the row the day already has for that game', () => {
    const base = { ...draftForGame(library[0], '1,5'), note: 'Synced' };
    const dlc = { ...draftForGame(library[1], '0,5'), experienceId: 20, runLabel: 'Run DLC', note: 'Boss' };
    const rows = switchDraftGame([base, dlc], 0, library[1], playing, 'es');
    expect(rows).toEqual([{ ...dlc, hoursText: '2', note: 'Boss\nSynced' }]);
  });

  it('changes nothing when the row is already on that game', () => {
    const rows = [draftForGame(library[0], '1')];
    expect(switchDraftGame(rows, 0, library[0], playing, 'es')).toBe(rows);
  });
});

describe('preset game (?game=)', () => {
  const library = [
    { id: 1, name: 'Hades', coverImageUrl: null, category: 'SINGLEPLAYER' },
    { id: 2, name: 'Apex Legends', coverImageUrl: null, category: 'ONLINE' },
  ] as Game[];
  const run = (experienceId: number, gameId: number) =>
    ({ experienceId, gameId, gameName: 'Hades', runLabel: `Run ${experienceId}` }) as InProgressExperience;

  it('adds the game last with its only run in progress, pointing at the new row', () => {
    const existing = [draftForGame(library[1])];
    const preset = presetGameRow(existing, library, [run(11, 1)], 1)!;
    expect(preset.index).toBe(1);
    expect(preset.games.map((g) => g.gameId)).toEqual([2, 1]);
    expect(preset.games[1]).toMatchObject({ gameName: 'Hades', experienceId: 11, runLabel: 'Run 11', hoursText: '' });
  });

  it('leaves the run to choose when the game has several in progress', () => {
    const preset = presetGameRow([], library, [run(11, 1), run(12, 1)], 1)!;
    expect(preset.games[0]).toMatchObject({ experienceId: null, runLabel: null });
  });

  it('points at the existing row without touching the day', () => {
    const existing = [draftForGame(library[1]), draftForGame(library[0], '1')];
    const preset = presetGameRow(existing, library, [], 1)!;
    expect(preset).toEqual({ games: existing, index: 1 });
  });

  it('is null for a game outside the library', () => {
    expect(presetGameRow([], library, [], 99)).toBeNull();
  });

  it('reads only positive whole ids from the param', () => {
    expect(diaryGameParam('42')).toBe(42);
    expect(diaryGameParam(null)).toBeNull();
    expect(diaryGameParam('0')).toBeNull();
    expect(diaryGameParam('-3')).toBeNull();
    expect(diaryGameParam('1.5')).toBeNull();
    expect(diaryGameParam('abc')).toBeNull();
  });
});
