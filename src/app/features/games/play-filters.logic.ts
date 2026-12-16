import { Game } from '../../core/models/game.model';
import { ExperienceStatus } from '../../core/models/experience.model';
import { OnlineGameFact, OnlineYearFact, PlayFacts, RunFact } from '../../core/models/stats.model';

/**
 * Library filters that look at the runs (and online play years) behind a game, so a stats row can
 * link to "the games behind this figure". They follow the stats rules exactly: the played year is
 * ExperiencePeriod.yearOf (sent by the API), days to finish are the completion stats' (completed
 * runs with both dates), and run hours are bucketed like "Duration vs rating" (completed runs,
 * `min <= hours < max`).
 *
 * Game level vs run level: the stats count runs, the library lists games. A game matches when ANY
 * of its runs satisfies every active run filter at once (year, platform, days, hours on the same
 * run), so "PS5 in 2024" means a PS5 run of 2024, not a PS5 run plus some 2024 run. A picked run
 * status, platinum or 100% joins them: "platinum, played in 2025" is a 2025 run with the platinum.
 * On their own (no year, platform, days or hours) those three are the game's: what its card shows.
 * Online play (diary hours counted into online playtime) satisfies the year filter, with the
 * platforms and achievements of the game's online playtime, never days, hours or a run status.
 */

/** A closed `min..max` range of whole numbers; `max` null means open-ended. */
export interface NumberRange {
  min: number;
  max: number | null;
}

/** Run filters from the URL; all null: inactive. */
export interface PlayFilters {
  /** Played year (`year=2024`). */
  year: number | null;
  /** Days from start to end of a completed run, both ends inclusive (`days=8-30`, `days=366-`). */
  days: NumberRange | null;
  /** Hours of a completed run, `min <= hours < max` like the API buckets (`hours=10-30`, `hours=60-`). */
  runHours: NumberRange | null;
}

export const NO_PLAY_FILTERS: PlayFilters = { year: null, days: null, runHours: null };

export function hasPlayFilters(filters: PlayFilters): boolean {
  return filters.year !== null || filters.days !== null || filters.runHours !== null;
}

/** Number of active run filters (for the filter button's count). */
export function playFilterCount(filters: PlayFilters): number {
  return (filters.year !== null ? 1 : 0) + (filters.days ? 1 : 0) + (filters.runHours ? 1 : 0);
}

/** `year=` of the library: a plausible 4-digit year, else null. */
export function parsePlayedYear(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 1970 && year <= 2999 ? year : null;
}

/** `min-max` or `min-` (open-ended) with whole numbers, `min <= max`; anything else is null. */
export function parseRange(value: string | null | undefined): NumberRange | null {
  const match = /^(\d{1,5})-(\d{1,5})?$/.exec(value ?? '');
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] !== undefined ? Number(match[2]) : null;
  return max !== null && max < min ? null : { min, max };
}

/** URL form of a range (`8-30`, `366-`); null (param removed) without one. */
export function serializeRange(range: NumberRange | null | undefined): string | null {
  return range ? `${range.min}-${range.max ?? ''}` : null;
}

/** A range from an API bucket (`maxDays` / `maxHours` null: open-ended). */
export function bucketRange(min: number, max: number | null | undefined): NumberRange {
  return { min: Math.round(min), max: max === null || max === undefined ? null : Math.round(max) };
}

/** `decade=1990`: a year ending in 0 between 1950 and 2990, else null. */
export function parseDecade(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const decade = Number(value);
  return decade % 10 === 0 && decade >= 1950 && decade <= 2990 ? decade : null;
}

/** `released=1998`: a release year from 1950 to 2999, else null. */
export function parseReleaseYear(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 1950 ? year : null;
}

/** Released in `year`; no year picked: every game. */
export function matchesReleaseYear(game: Pick<Game, 'releaseDate'>, year: number | null | undefined): boolean {
  if (year === null || year === undefined) return true;
  return Number(/^(\d{4})/.exec(game.releaseDate ?? '')?.[1]) === year;
}

/** Released in `decade` (its first year .. first year + 9); no decade picked: every game. */
export function matchesDecade(game: Pick<Game, 'releaseDate'>, decade: number | null | undefined): boolean {
  if (decade === null || decade === undefined) return true;
  const year = Number(/^(\d{4})/.exec(game.releaseDate ?? '')?.[1]);
  return Number.isInteger(year) && year >= decade && year <= decade + 9;
}

/** A game's runs and online play years. */
export interface GamePlay {
  runs: RunFact[];
  online: OnlineYearFact[];
  /** The game's online playtime, if any. */
  onlineGame?: OnlineGameFact;
}

/** What else the matching run must meet besides the run filters and the platforms. */
export interface RunTraits {
  /** Run status tab; null or absent: any. EN_CURSO also takes a beaten run whose postgame goes on. */
  status?: ExperienceStatus | null;
  platinum?: boolean;
  fullCompletion?: boolean;
}

/** Play facts grouped by game id. */
export type PlayIndex = ReadonlyMap<number, GamePlay>;

export function buildPlayIndex(facts: PlayFacts): PlayIndex {
  const index = new Map<number, GamePlay>();
  const entry = (gameId: number): GamePlay => {
    let play = index.get(gameId);
    if (!play) {
      play = { runs: [], online: [] };
      index.set(gameId, play);
    }
    return play;
  };
  for (const run of facts.runs ?? []) entry(run.gameId).runs.push(run);
  for (const online of facts.onlineYears ?? []) entry(online.gameId).online.push(online);
  for (const onlineGame of facts.onlineGames ?? []) entry(onlineGame.gameId).onlineGame = onlineGame;
  return index;
}

function inClosed(value: number, range: NumberRange): boolean {
  return value >= range.min && (range.max === null || value <= range.max);
}

function inHalfOpen(value: number, range: NumberRange): boolean {
  return value >= range.min && (range.max === null || value < range.max);
}

/** The run's credits year, or any year it was played in (`hoursByYear`: before the credits, its postgame). */
function playedInYear(run: RunFact, year: number): boolean {
  return run.year === year || (run.hoursByYear ?? []).some((y) => y.year === year && y.hours > 0);
}

function onPlatform(id: number | null, platforms: readonly string[]): boolean {
  return !platforms.length || (id !== null && platforms.includes(String(id)));
}

/** The achievements asked for are in `facts`; unknown ones (older API) pass, the game's own flags still apply. */
function hasAchievements(facts: Pick<RunFact, 'platinum' | 'fullCompletion'> | undefined, traits: RunTraits): boolean {
  return (!traits.platinum || (facts?.platinum ?? true)) && (!traits.fullCompletion || (facts?.fullCompletion ?? true));
}

function hasStatus(run: RunFact, status: ExperienceStatus | null | undefined): boolean {
  return !status || run.status === status || (status === 'EN_CURSO' && run.postgame === true);
}

/** The run satisfies every active run filter and trait (and, when platforms are picked, is on one of them). */
export function runMatches(
  run: RunFact,
  filters: PlayFilters,
  platforms: readonly string[] = [],
  traits: RunTraits = {},
): boolean {
  return (
    (filters.year === null || playedInYear(run, filters.year)) &&
    onPlatform(run.platformId, platforms) &&
    (!filters.days || (run.daysToFinish !== null && run.daysToFinish !== undefined && inClosed(run.daysToFinish, filters.days))) &&
    (!filters.runHours || (run.status === 'COMPLETADO' && inHalfOpen(run.hours ?? 0, filters.runHours))) &&
    hasStatus(run, traits.status) &&
    hasAchievements(run, traits)
  );
}

/** Filters that pick runs are set (played year, days, hours or platforms): status and achievements must be those runs'. */
export function picksRuns(filters: PlayFilters | undefined, platforms: readonly string[] | undefined): boolean {
  return hasPlayFilters(filters ?? NO_PLAY_FILTERS) || !!platforms?.length;
}

/**
 * Whether the game passes the run filters: inactive filters pass everything; active ones need the
 * game's play facts (a game without any fails). `platforms` (picked platform ids) and `traits` are
 * checked on the same run or online play, see the module comment.
 */
export function matchesPlay(
  play: GamePlay | undefined,
  filters: PlayFilters,
  platforms: readonly string[] = [],
  traits: RunTraits = {},
): boolean {
  const anyTrait = !!traits.status || !!traits.platinum || !!traits.fullCompletion;
  // Platforms alone are the game's (matchesPlatforms): there is nothing to match them with.
  if (!hasPlayFilters(filters) && !(platforms.length && anyTrait)) return true;
  if (!play) return false;
  return (
    play.runs.some((run) => runMatches(run, filters, platforms, traits)) || !!matchedOnline(play, filters, platforms, traits)
  );
}

/** The game's online play that passes the run filters: the filter year's, or all of it without a year. */
function matchedOnline(
  play: GamePlay,
  filters: PlayFilters,
  platforms: readonly string[],
  traits: RunTraits,
): OnlineYearFact | OnlineGameFact | null {
  // Online play has no days to finish, run hours nor status.
  if (filters.days || filters.runHours || traits.status || !hasAchievements(play.onlineGame, traits)) return null;
  const online = filters.year !== null ? play.online.find((o) => o.year === filters.year) : play.onlineGame;
  return online && (!platforms.length || online.platformIds.some((id) => onPlatform(id, platforms))) ? online : null;
}

/**
 * Online hours behind the run filters: of the filter's year (all time without one) and the picked
 * platforms. Null when no online play passes them, or when an older API does not send its hours.
 */
export function matchedOnlineHours(
  play: GamePlay,
  filters: PlayFilters,
  platforms: readonly string[] = [],
  traits: RunTraits = {},
): number | null {
  const online = matchedOnline(play, filters, platforms, traits);
  if (!online) return null;
  if (!platforms.length) return online.hours ?? null;
  return online.platformHours?.reduce((sum, p) => sum + (onPlatform(p.platformId, platforms) ? p.hours : 0), 0) ?? null;
}
