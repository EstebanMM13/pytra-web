import { HttpErrorResponse } from '@angular/common/http';
import {
  DIARY_PLATFORM_REQUIRED,
  DIARY_RUN_REQUIRED,
  DiaryDay,
  DiaryDayRequest,
  INVALID_DIARY_RUN,
  INVALID_PLATFORM,
} from '../../core/models/diary.model';
import { Game, GameCategory } from '../../core/models/game.model';
import { InProgressExperience } from '../../core/models/stats.model';
import { formatHoursInput, parseDecimal } from '../../shared/utils/decimal-input';
import { RUN_DATE_MIN, runDateMax } from '../../shared/utils/run-dates';
import { dlcIndex } from '../games/library.logic';

/** Pure helpers behind the play diary: the month calendar, the day editor's draft and its payload. */

/** Most hours one game can take in a day (the API's limit). */
export const MAX_DIARY_HOURS = 24;

/** Heat level of a calendar day: 0 nothing played, 1..4 more hours. */
export type DiaryLevel = 0 | 1 | 2 | 3 | 4;

/** Upper bounds (exclusive) of levels 1, 2 and 3; anything above is level 4. */
const LEVEL_BOUNDS: readonly number[] = [2, 3.5, 5];

/** Hour range of a heat level for the legend: `min` inclusive, `max` exclusive (null = open end). */
export interface LevelRange {
  level: DiaryLevel;
  min: number | null;
  max: number | null;
}

/** Legend entries, level 0 (nothing played) to 4, built from the same bounds as `intensityLevel`. */
export function levelRanges(): LevelRange[] {
  const ranges: LevelRange[] = [{ level: 0, min: null, max: null }];
  for (let i = 0; i <= LEVEL_BOUNDS.length; i++) {
    ranges.push({
      level: (i + 1) as DiaryLevel,
      min: i === 0 ? null : LEVEL_BOUNDS[i - 1],
      max: i < LEVEL_BOUNDS.length ? LEVEL_BOUNDS[i] : null,
    });
  }
  return ranges;
}

/** Cell background per heat level, brand purple for activity (the diary calendar and the stats activity heatmap share them). */
export const DIARY_LEVEL_CLASS: Record<DiaryLevel, string> = {
  // Light theme: the hover grey vanishes on the light cards, so empty days take a text-tinted grey.
  0: 'bg-hover/50 light:bg-[color-mix(in_srgb,var(--pt-text)_11%,transparent)]',
  1: 'bg-[color-mix(in_srgb,var(--pt-brand)_22%,transparent)] light:bg-[color-mix(in_srgb,var(--pt-brand)_30%,transparent)]',
  2: 'bg-[color-mix(in_srgb,var(--pt-brand)_42%,transparent)]',
  3: 'bg-[color-mix(in_srgb,var(--pt-brand)_66%,transparent)] text-white',
  4: 'bg-brand text-white',
};

/** Heat level for a day's total hours. */
export function intensityLevel(hours: number | null | undefined): DiaryLevel {
  const h = hours ?? 0;
  if (!(h > 0)) return 0;
  const index = LEVEL_BOUNDS.findIndex((bound) => h < bound);
  return (index === -1 ? 4 : index + 1) as DiaryLevel;
}

export interface CalendarCell {
  /** `yyyy-mm-dd`. */
  date: string;
  day: number;
  /** Belongs to the shown month (leading/trailing days of the neighbour months are false). */
  inMonth: boolean;
  isToday: boolean;
  /** Later than the last date the API accepts (tomorrow): not selectable. */
  disabled: boolean;
  hours: number;
  level: DiaryLevel;
  /** The day has an entry (games or a note), even with no hours. */
  hasEntry: boolean;
  gameCount: number;
  /** The day's games, most played first (covers and dots in the cell, names in its label). */
  games: CalendarGame[];
}

/** A game played on a calendar day. */
export interface CalendarGame {
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function fromUtc(date: Date): string {
  return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** `{ year, month }` (month 1..12) moved by `delta` months. */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Years the month picker always offers, even without data in them (one full row). */
const PICKER_MIN_YEARS = 4;

/**
 * Years of the month picker, newest first and without gaps: from the first one with data (or the
 * shown one, when older) to `last`, the year of the last date the diary accepts.
 */
export function pickerYears(dataYears: readonly number[], shown: number, last: number): number[] {
  const newest = Math.max(last, shown);
  const oldest = Math.min(shown, last - PICKER_MIN_YEARS + 1, ...dataYears);
  return Array.from({ length: newest - oldest + 1 }, (_, i) => newest - i);
}

/** `{ year, month }` of an ISO date; null when it is not one. */
export function monthOf(iso: string | null | undefined): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!match) return null;
  const month = +match[2];
  return month >= 1 && month <= 12 ? { year: +match[1], month } : null;
}

/** Days in a month (month 1..12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Monday-first weeks a month spans: 4 to 6. */
function weekCount(year: number, month: number): number {
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  return Math.ceil((offset + daysInMonth(year, month)) / 7);
}

/** First and last date of the weeks shown for a month (Monday first, only the weeks the month needs). */
export function gridRange(year: number, month: number): { from: string; to: string } {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month - 1, 1 - offset));
  const end = new Date(Date.UTC(year, month - 1, 1 - offset + weekCount(year, month) * 7 - 1));
  return { from: fromUtc(start), to: fromUtc(end) };
}

/** The day's games, most played first. */
function calendarGames(entry: DiaryDay | undefined): CalendarGame[] {
  return [...(entry?.games ?? [])]
    .sort((a, b) => b.hours - a.hours)
    .map((g) => ({ gameId: g.gameId, gameName: g.gameName ?? '', coverImageUrl: g.coverImageUrl }));
}

/**
 * The month as the Monday-first weeks it spans (4 to 6), each day with the hours of its diary entry.
 * `today` and `max` are ISO dates (max: last selectable day, tomorrow by default).
 */
export function buildMonthGrid(
  year: number,
  month: number,
  days: readonly DiaryDay[],
  today: string,
  max: string = runDateMax(),
): CalendarCell[][] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const start = gridRange(year, month).from;
  const [sy, sm, sd] = start.split('-').map(Number);
  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < weekCount(year, month); w++) {
    const week: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(Date.UTC(sy, sm - 1, sd + w * 7 + d));
      const iso = fromUtc(date);
      const entry = byDate.get(iso);
      const hours = entry?.totalHours ?? 0;
      week.push({
        date: iso,
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() + 1 === month,
        isToday: iso === today,
        disabled: iso > max || iso < RUN_DATE_MIN,
        hours,
        level: intensityLevel(hours),
        hasEntry: !!entry,
        gameCount: entry?.games.length ?? 0,
        games: calendarGames(entry),
      });
    }
    weeks.push(week);
  }
  return weeks;
}

/** Colours of the month's five most played games (summary bar and calendar dots). */
export const MONTH_GAME_COLORS: readonly string[] = [
  'var(--pt-brand)',
  'var(--pt-gold)',
  'var(--pt-completion)',
  'var(--pt-tried)',
  'var(--pt-platform-switch)',
];

/** The other games' share: the neutral colour of the stats charts' rest slice. */
const REST_SLICE_COLOR = 'var(--pt-border-strong)';

/** Games of the month with their own colour in the summary; the rest share "others". */
const MONTH_TOP_GAMES = MONTH_GAME_COLORS.length;

/** A game's share of the month's hours (`gameId` null: the other games together). */
export interface MonthGameShare {
  gameId: number | null;
  gameName: string;
  coverImageUrl: string | null;
  hours: number;
  color: string;
}

export interface MonthSummary {
  /** Hours played in the month. */
  hours: number;
  /** Days of the month with hours. */
  playedDays: number;
  daysInMonth: number;
  /** Most played game of the month; null when nothing was played. */
  topGame: MonthGameShare | null;
  /** The five most played games with their colour, then the rest as one "others" share (when any). */
  split: MonthGameShare[];
  othersColor: string;
  /** Colour of a game: its own when among the five most played, the others colour otherwise. */
  colorOf: (gameId: number) => string;
}

/** Hours, days played, most played game and hours split per game of the month's own days. */
export function monthSummary(days: readonly DiaryDay[], year: number, month: number): MonthSummary {
  const prefix = `${year}-${pad(month)}-`;
  const own = days.filter((d) => d.date.startsWith(prefix));
  const perGame = new Map<number, MonthGameShare>();
  for (const day of own) {
    for (const line of day.games) {
      const share = perGame.get(line.gameId);
      if (share) {
        share.hours = round2(share.hours + line.hours);
        share.coverImageUrl ??= line.coverImageUrl;
      } else {
        perGame.set(line.gameId, {
          gameId: line.gameId,
          gameName: line.gameName ?? '',
          coverImageUrl: line.coverImageUrl,
          hours: round2(line.hours),
          color: REST_SLICE_COLOR,
        });
      }
    }
  }
  const ranked = [...perGame.values()]
    .filter((g) => g.hours > 0)
    .sort((a, b) => b.hours - a.hours || a.gameName.localeCompare(b.gameName));
  const top = ranked.slice(0, MONTH_TOP_GAMES).map((g, i) => ({ ...g, color: MONTH_GAME_COLORS[i] }));
  const rest = ranked.slice(MONTH_TOP_GAMES);
  const split = [...top];
  if (rest.length) {
    split.push({
      gameId: null,
      gameName: '',
      coverImageUrl: null,
      hours: round2(rest.reduce((sum, g) => sum + g.hours, 0)),
      color: REST_SLICE_COLOR,
    });
  }
  const colors = new Map(top.map((g) => [g.gameId, g.color]));
  return {
    hours: monthTotal(own, year, month),
    playedDays: own.filter((d) => (d.totalHours ?? 0) > 0).length,
    daysInMonth: daysInMonth(year, month),
    topGame: top[0] ?? null,
    split,
    othersColor: REST_SLICE_COLOR,
    colorOf: (gameId) => colors.get(gameId) ?? REST_SLICE_COLOR,
  };
}

/** Latest date with an entry; null when there is none. */
export function lastLoggedDate(days: readonly DiaryDay[]): string | null {
  return days.reduce<string | null>((latest, d) => (latest === null || d.date > latest ? d.date : latest), null);
}

/** Total hours of the month's own days (neighbour-month days in the grid are left out). */
export function monthTotal(days: readonly DiaryDay[], year: number, month: number): number {
  const prefix = `${year}-${pad(month)}-`;
  return round2(
    days.filter((d) => d.date.startsWith(prefix)).reduce((sum, d) => sum + (d.totalHours ?? 0), 0),
  );
}

/** Short weekday names, Monday first, in `locale`. */
export function weekdayLabels(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    format.format(new Date(Date.UTC(2024, 0, 1 + i))).replace('.', ''),
  );
}

/** "octubre de 2026" / "October 2026". */
export function monthLabel(year: number, month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** "sáb, 24 oct" / "Sat, Oct 24" (with the year when it is not `currentYear`). */
export function dayLabel(iso: string, locale: string, currentYear?: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  };
  if (currentYear !== undefined && y !== currentYear) options.year = 'numeric';
  return new Intl.DateTimeFormat(locale, options).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "domingo, 18 de octubre" / "Sunday, October 18" (with the year when it is not `currentYear`). */
export function longDayLabel(iso: string, locale: string, currentYear?: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  };
  if (currentYear !== undefined && y !== currentYear) options.year = 'numeric';
  return new Intl.DateTimeFormat(locale, options).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * The month of a `?month=YYYY-MM` param (the diary opens on it), or null when it is malformed or
 * outside the diary's dates (before its first day or after this month).
 */
export function diaryMonthParam(value: string | null | undefined): { year: number; month: number } | null {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return null;
  const first = `${value}-01`;
  return isValidDiaryDate(first) ? monthOf(first) : null;
}

/** A selectable diary date: an ISO date from 1970-01-01 to `max` (tomorrow), like run dates. */
export function isValidDiaryDate(
  value: string | null | undefined,
  max: string = runDateMax(),
): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= RUN_DATE_MIN && value <= max;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Hours typed for a game: more than 0, at most 24, with up to two decimals ("1,5" accepted). */
export function parseDiaryHours(text: string): number | null {
  const value = parseDecimal(text);
  if (value === null || Number.isNaN(value) || value <= 0 || value > MAX_DIARY_HOURS) return null;
  return round2(value) === value ? value : null;
}

/** A game row of the day editor. */
export interface DiaryDraftGame {
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
  category: GameCategory | null;
  experienceId: number | null;
  runLabel: string | null;
  hoursText: string;
  note: string;
  /** Known from a saved day: the platform sync counts this game's hours. */
  synced: boolean;
  /** Online platform the hours were played on (asked for online games played on two or more). */
  platformId: number | null;
  /** HYBRID games: the hours go to the online playtime instead of a run. */
  online: boolean;
  /** Written by the platform sync: a record only, no run or platform to pick. */
  autoSynced: boolean;
  /** Linked game played outside the linked store on a platform it covers: count the hours anyway. */
  outsideSync: boolean;
}

/** The row's hours go to the online playtime: an ONLINE game, or a HYBRID one sent to online. */
export function draftGoesOnline(game: Pick<DiaryDraftGame, 'category' | 'online'>): boolean {
  return game.category === 'ONLINE' || (game.category === 'HYBRID' && game.online);
}

/** Editor rows for a saved day (names and categories completed from the library when known). */
export function draftFromDay(
  day: DiaryDay,
  library: readonly Game[],
  lang: string,
): DiaryDraftGame[] {
  const games = new Map(library.map((g) => [g.id, g]));
  return day.games.map((line) => {
    const game = games.get(line.gameId);
    return {
      gameId: line.gameId,
      gameName: line.gameName ?? game?.name ?? '',
      coverImageUrl: line.coverImageUrl ?? game?.coverImageUrl ?? null,
      category: game?.category ?? null,
      experienceId: line.experienceId,
      runLabel: line.runLabel,
      hoursText: formatHoursInput(line.hours, lang),
      note: line.note ?? '',
      synced: line.synced,
      platformId: line.platformId ?? null,
      // Counted without a run: the hours went to the online playtime.
      online: line.countsHours && line.experienceId === null,
      autoSynced: line.autoSynced ?? false,
      outsideSync: false,
    };
  });
}

/** A new editor row for a library game. */
export function draftForGame(
  game: Pick<Game, 'id' | 'name' | 'coverImageUrl' | 'category'>,
  hoursText = '',
): DiaryDraftGame {
  return {
    gameId: game.id,
    gameName: game.name,
    coverImageUrl: game.coverImageUrl,
    category: game.category,
    experienceId: null,
    runLabel: null,
    hoursText,
    note: '',
    synced: false,
    platformId: null,
    online: false,
    autoSynced: false,
    outsideSync: false,
  };
}

export type DiaryRequestResult =
  | { ok: true; request: DiaryDayRequest }
  /** Indexes of the rows whose hours are missing or invalid. */
  | { ok: false; invalid: number[] };

/** The PUT body for the editor's state, or the rows that block it. */
export function toDayRequest(note: string, games: readonly DiaryDraftGame[]): DiaryRequestResult {
  const invalid: number[] = [];
  const request: DiaryDayRequest = { note: note.trim() || null, games: [] };
  games.forEach((game, index) => {
    const hours = parseDiaryHours(game.hoursText);
    if (hours === null) {
      invalid.push(index);
      return;
    }
    request.games.push({
      gameId: game.gameId,
      // A HYBRID row sent to online drops the run it may have had picked before.
      ...(game.experienceId !== null && !(game.category === 'HYBRID' && game.online)
        ? { experienceId: game.experienceId }
        : {}),
      hours,
      note: game.note.trim() || null,
      ...(game.platformId !== null ? { platformId: game.platformId } : {}),
      ...(game.category === 'HYBRID' ? { online: game.online } : {}),
      ...(game.outsideSync ? { outsideSync: true } : {}),
    });
  });
  return invalid.length ? { ok: false, invalid } : { ok: true, request };
}

/**
 * Rows the API could not place on a run (400 DIARY_RUN_REQUIRED / INVALID_DIARY_RUN), from its
 * `games[i].experienceId` field errors; null when the error is something else.
 */
export function runErrorIndexes(err: unknown): number[] | null {
  if (!(err instanceof HttpErrorResponse) || err.status !== 400) return null;
  const body = (err.error ?? null) as { message?: unknown; fieldErrors?: unknown } | null;
  if (body?.message !== DIARY_RUN_REQUIRED && body?.message !== INVALID_DIARY_RUN) return null;
  const fields =
    body.fieldErrors && typeof body.fieldErrors === 'object' ? Object.keys(body.fieldErrors) : [];
  return fields
    .map((field) => /^games\[(\d+)\]\.experienceId$/.exec(field)?.[1])
    .filter((index): index is string => index !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * Rows the API needs an online platform for (400 DIARY_PLATFORM_REQUIRED / INVALID_PLATFORM), from its
 * `games[i].platformId` field errors; null when the error is something else.
 */
export function platformErrorIndexes(err: unknown): number[] | null {
  if (!(err instanceof HttpErrorResponse) || err.status !== 400) return null;
  const body = (err.error ?? null) as { message?: unknown; fieldErrors?: unknown } | null;
  if (body?.message !== DIARY_PLATFORM_REQUIRED && body?.message !== INVALID_PLATFORM) return null;
  const fields =
    body.fieldErrors && typeof body.fieldErrors === 'object' ? Object.keys(body.fieldErrors) : [];
  return fields
    .map((field) => /^games\[(\d+)\]\.platformId$/.exec(field)?.[1])
    .filter((index): index is string => index !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
}

/** Lower-case, accent-free text for searching names. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Library games matching `query` (name contains it, accents ignored), excluding `exclude`, best first. */
export function searchLibrary(
  games: readonly Game[],
  query: string,
  exclude: ReadonlySet<number>,
  limit = 8,
): Game[] {
  const q = fold(query);
  if (!q) return [];
  return games
    .filter((g) => !exclude.has(g.id) && g.reviewStatus !== 'PENDING_REVIEW')
    .map((g) => ({ g, at: fold(g.name).indexOf(q) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at || a.g.name.localeCompare(b.g.name))
    .slice(0, limit)
    .map(({ g }) => g);
}

/** "Playing now" quick chips: one per game with a run in progress, not already in the day. */
export function playingNowGames(
  runs: readonly InProgressExperience[],
  exclude: ReadonlySet<number>,
): Pick<Game, 'id' | 'name' | 'coverImageUrl'>[] {
  const seen = new Set<number>();
  const chips: Pick<Game, 'id' | 'name' | 'coverImageUrl'>[] = [];
  for (const run of runs) {
    if (exclude.has(run.gameId) || seen.has(run.gameId)) continue;
    seen.add(run.gameId);
    chips.push({ id: run.gameId, name: run.gameName, coverImageUrl: run.coverImageUrl });
  }
  return chips;
}

/**
 * The games a line's hours can go to when its game has DLCs: the base game and its confirmed DLCs (in release
 * order), keyed by each of them. Games without DLCs are left out. A synced line names the base game even when a
 * DLC was played: the platforms do not tell them apart.
 */
export function dlcFamilies(library: readonly Game[]): Map<number, Game[]> {
  const confirmed = library.filter((g) => g.reviewStatus !== 'PENDING_REVIEW');
  const byId = new Map(confirmed.map((g) => [g.id, g]));
  const families = new Map<number, Game[]>();
  for (const [baseId, dlcs] of dlcIndex(confirmed)) {
    const base = byId.get(baseId);
    if (!base) continue;
    const family = [base, ...dlcs];
    for (const member of family) families.set(member.id, family);
  }
  return families;
}

/**
 * Moves row `index` to `target` (the base game or one of its DLCs): the hours and note stay, the run is the
 * target's only run being played (else the API or the user picks it). A day already holding the target gets the
 * hours added to that row instead. The API then takes the hours out of the old game's run, sync-written or not.
 */
export function switchDraftGame(
  games: readonly DiaryDraftGame[],
  index: number,
  target: Pick<Game, 'id' | 'name' | 'coverImageUrl' | 'category'>,
  playing: readonly InProgressExperience[],
  lang: string,
): readonly DiaryDraftGame[] {
  const row = games[index];
  if (!row || row.gameId === target.id) return games;
  const existing = games.findIndex((g) => g.gameId === target.id);
  if (existing >= 0) {
    const into = games[existing];
    const hours = round2((parseDiaryHours(into.hoursText) ?? 0) + (parseDiaryHours(row.hoursText) ?? 0));
    const note = [into.note.trim(), row.note.trim()].filter(Boolean).join('\n');
    const merged = { ...into, hoursText: formatHoursInput(hours, lang), note };
    return games.flatMap((g, i) => (i === index ? [] : i === existing ? [merged] : [g]));
  }
  const runs = playing.filter((r) => r.gameId === target.id);
  const run = runs.length === 1 ? runs[0] : null;
  const moved: DiaryDraftGame = {
    ...draftForGame(target, row.hoursText),
    note: row.note,
    experienceId: run?.experienceId ?? null,
    runLabel: run?.runLabel ?? null,
  };
  return games.map((g, i) => (i === index ? moved : g));
}

/** Sum of the valid hours typed in the editor. */
export function draftTotal(games: readonly DiaryDraftGame[]): number {
  return round2(games.reduce((sum, g) => sum + (parseDiaryHours(g.hoursText) ?? 0), 0));
}

/**
 * The day's rows with a line for `gameId` ready for its hours (`/diary?date=…&game=…`, the dashboard's
 * "log session"): the existing line, or a new one added last with the game's run in progress when it has
 * exactly one. `index` is the row to focus. Null when the game is not in the library (the param is ignored).
 */
export function presetGameRow(
  games: readonly DiaryDraftGame[],
  library: readonly Pick<Game, 'id' | 'name' | 'coverImageUrl' | 'category'>[],
  playing: readonly InProgressExperience[],
  gameId: number,
): { games: readonly DiaryDraftGame[]; index: number } | null {
  const existing = games.findIndex((g) => g.gameId === gameId);
  if (existing >= 0) return { games, index: existing };
  const game = library.find((g) => g.id === gameId);
  if (!game) return null;
  const runs = playing.filter((r) => r.gameId === gameId);
  const run = runs.length === 1 ? runs[0] : null;
  const row: DiaryDraftGame = {
    ...draftForGame(game),
    experienceId: run?.experienceId ?? null,
    runLabel: run?.runLabel ?? null,
  };
  return { games: [...games, row], index: games.length };
}

/** The `game` query param of the diary: a positive whole id, or null. */
export function diaryGameParam(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 && Number.isSafeInteger(id) ? id : null;
}
