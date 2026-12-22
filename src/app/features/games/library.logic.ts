import { ExperienceStatus } from '../../core/models/experience.model';
import { RunFact } from '../../core/models/stats.model';
import { Game, GameCategory } from '../../core/models/game.model';
import { PlatformRef } from '../../core/models/platform.model';
import { distinctPlatformRefs } from '../../core/services/platform.logic';
import { todayIso } from '../../shared/utils/run-dates';
import { STATUS_TONES } from '../../shared/ui/status-pill';
import {
  NO_PLAY_FILTERS,
  PlayFilters,
  PlayIndex,
  RunTraits,
  hasPlayFilters,
  matchedOnlineHours,
  matchesDecade,
  matchesPlay,
  matchesReleaseYear,
  picksRuns,
  playFilterCount,
  runMatches,
} from './play-filters.logic';

/**
 * Status tab of the library toolbar. `PENDIENTE` is the game's backlog flag (`Game.backlog`), plus games
 * with no runs yet except online ones: those are tracked through online playtime, not runs, so they only
 * show under `ALL` (and with the panel's type filter). Online is a game type, not a status: no tab of its own.
 */
export type LibraryStatusFilter = 'ALL' | 'EN_CURSO' | 'COMPLETADO' | 'ABANDONADO' | 'PROBADO' | 'PENDIENTE';
export type LibrarySort = 'recent' | 'name' | 'rating' | 'hours';

/** Tab order: what you are playing first. */
export const LIBRARY_STATUS_FILTERS: readonly LibraryStatusFilter[] = [
  'ALL',
  'EN_CURSO',
  'COMPLETADO',
  'PROBADO',
  'ABANDONADO',
  'PENDIENTE',
];

/**
 * Type filter an old `status=ONLINE` link stands for (the removed Online tab): the Online category.
 * Null for any other status.
 */
export function legacyStatusCategory(status: string | null): GameCategory | null {
  return status === 'ONLINE' ? 'ONLINE' : null;
}

/**
 * Status tabs worth showing: those with games, plus `ALL` and the active one (reached by URL, it shows
 * its 0 and the empty state). Every tab while the counts are unknown (null).
 */
export function visibleStatusTabs(
  statuses: readonly LibraryStatusFilter[],
  counts: Record<LibraryStatusFilter, number> | null,
  active: LibraryStatusFilter,
): readonly LibraryStatusFilter[] {
  if (!counts) return statuses;
  return statuses.filter((s) => s === 'ALL' || s === active || (counts[s] ?? 0) > 0);
}
export const LIBRARY_SORTS: readonly LibrarySort[] = ['recent', 'name', 'rating', 'hours'];
export const LIBRARY_PAGE_SIZE = 10;

/** Category dropdown of the toolbar: a game category or all. */
export type LibraryCategoryFilter = 'ALL' | GameCategory;

export const GAME_CATEGORIES: readonly GameCategory[] = ['SINGLEPLAYER', 'ONLINE', 'HYBRID'];
export const LIBRARY_CATEGORY_FILTERS: readonly LibraryCategoryFilter[] = ['ALL', ...GAME_CATEGORIES];

/**
 * Platforms the user's games were played on, distinct, by name (the options of the platform filter).
 * The API's platformRefs already merge run platforms with the online playtime's platforms.
 */
export function libraryPlatforms(games: readonly Game[]): PlatformRef[] {
  return distinctPlatformRefs(games.flatMap((g) => g.platformRefs ?? [])).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
  );
}

export interface LibraryQuery {
  text: string;
  status: LibraryStatusFilter;
  sort: LibrarySort;
  /** The sort's opposite direction: fewest hours, worst rating, Z–A, oldest played. Missing values stay last. */
  reverse?: boolean;
  /** Game rating range (`rating=7-8.5`, `rating=9-`), both ends included; unrated games are left out. */
  rating?: RatingRange | null;
  /** Catalog platform ids (as text, they live in the URL); a game matches with ANY of them. Empty: all. */
  platforms?: readonly string[];
  /** Genre ids; a game matches when it has ALL of them. Empty: all. */
  genres?: readonly number[];
  /** Defaults to 'ALL' when omitted. */
  category?: LibraryCategoryFilter;
  /** Developer names; a game matches when its developer is ANY of them (accent/case-insensitive). Empty: all. */
  developers?: readonly string[];
  /** Publisher names; same rules as `developers`. */
  publishers?: readonly string[];
  /** Only games with a platinum run. */
  platinum?: boolean;
  /** Only games with a run completed at 100%. */
  fullCompletion?: boolean;
  /** Release decade (first year, e.g. 1990); null or omitted: any. */
  decade?: number | null;
  /** Release year (e.g. 1998); null or omitted: any. */
  released?: number | null;
  /** Run filters (played year, days to finish, run hours); see play-filters.logic. */
  play?: PlayFilters;
}

/** Steam imports waiting for review live on /steam until confirmed; the library only lists confirmed games. */
export function isLibraryGame(game: Game): boolean {
  return game.reviewStatus !== 'PENDING_REVIEW';
}

/** A DLC: a game that belongs to a base game (`parentGameId`). Older APIs send no base: standalone. */
export function isDlc(game: Game): boolean {
  return game.parentGameId != null;
}

/** DLCs of each base game (by base id), in release order (undated last), then name. */
export type DlcIndex = ReadonlyMap<number, readonly Game[]>;

export function dlcIndex(games: readonly Game[]): Map<number, Game[]> {
  const index = new Map<number, Game[]>();
  for (const game of games) {
    if (game.parentGameId != null) {
      index.set(game.parentGameId, [...(index.get(game.parentGameId) ?? []), game]);
    }
  }
  for (const dlcs of index.values()) {
    dlcs.sort(
      (a, b) =>
        (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999') || a.name.localeCompare(b.name, 'es'),
    );
  }
  return index;
}

/** Number of DLCs of a base game (0 for a standalone game or a DLC). */
export function dlcCount(game: Game, index: DlcIndex): number {
  return index.get(game.id)?.length ?? 0;
}

/** Integration the library's pending games were imported from; `mixed` when both or unknown. */
export type PendingSource = 'steam' | 'psn' | 'mixed';

/** i18n key (pluralized by count) of the library's pending review banner, per source. */
export const PENDING_BANNER_KEYS: Record<PendingSource, string> = {
  steam: 'library.pendingSteam',
  psn: 'library.pendingPsn',
  mixed: 'library.pendingMixed',
};

/**
 * Source of the pending games, from the ids of the Steam and PSN pending lists: `steam` or `psn`
 * only when every pending game is in that list, otherwise (both sources, or a list that failed to
 * load) `mixed`, so the copy never names the wrong store.
 */
export function pendingSource(
  pending: readonly Game[],
  steamIds: ReadonlySet<number>,
  psnIds: ReadonlySet<number>,
): PendingSource {
  if (pending.length > 0 && pending.every((g) => steamIds.has(g.id))) return 'steam';
  if (pending.length > 0 && pending.every((g) => psnIds.has(g.id))) return 'psn';
  return 'mixed';
}

/** Pending games of both integrations together: how many (distinct ids) and their source. */
export interface PendingSummary {
  count: number;
  source: PendingSource;
}

/** Sums the Steam and PSN pending lists (a game in both counts once) and names their source. */
export function pendingSummary(steam: readonly Game[], psn: readonly Game[]): PendingSummary {
  const pending = [...new Map([...steam, ...psn].map((g) => [g.id, g])).values()];
  const source = pendingSource(pending, new Set(steam.map((g) => g.id)), new Set(psn.map((g) => g.id)));
  return { count: pending.length, source };
}

/** Lower-case, accent-free text for forgiving name matching ("pokemon" finds "Pokémon"). */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Online (or hybrid) game with no runs: played through online playtime, so never "pending". */
export function isOnlineOnly(game: Game): boolean {
  return !game.lastExperienceStatus && (game.category === 'ONLINE' || game.category === 'HYBRID');
}

export function matchesStatus(game: Game, status: LibraryStatusFilter): boolean {
  if (status === 'ALL') {
    return true;
  }
  const last = game.lastExperienceStatus ?? null;
  if (status === 'EN_CURSO' && isInPostgame(game)) {
    // Beaten and still being played: it is both in progress and completed.
    return true;
  }
  if (status === 'PENDIENTE') {
    // "Pendiente" is the game's backlog flag; a game never played (and not online-only) waits too.
    return game.backlog === true || (last === null && !isOnlineOnly(game));
  }
  return last === status;
}

/** What a library row says for a game without runs: "Pendiente" in the backlog, "Online", or "Sin empezar". */
export function noRunsLabel(game: Game): 'library.backlog' | 'library.online' | 'library.notStarted' {
  if (game.backlog) return 'library.backlog';
  return isOnlineOnly(game) ? 'library.online' : 'library.notStarted';
}

/** The game's last run is beaten (COMPLETADO) but its postgame is still being played. */
export function isInPostgame(game: Game): boolean {
  return game.lastExperienceStatus === 'COMPLETADO' && game.lastExperiencePostgame === true;
}

/** ANY of the platforms (none picked: every game). */
export function matchesPlatforms(game: Game, platforms: readonly string[] | undefined): boolean {
  return !platforms?.length || (game.platformRefs ?? []).some((ref) => platforms.includes(String(ref.id)));
}

/** ALL of the genres, so each extra genre narrows the list (none picked: every game). */
export function matchesGenres(game: Game, genres: readonly number[] | undefined): boolean {
  if (!genres?.length) return true;
  const ids = new Set((game.genres ?? []).map((g) => g.id));
  return genres.every((id) => ids.has(id));
}

/** ANY of the names, compared accent/case-insensitively (none picked: every game). */
export function matchesName(value: string | null | undefined, names: readonly string[] | undefined): boolean {
  if (!names?.length) {
    return true;
  }
  const key = normalizeText(value ?? '');
  return !!key && names.some((name) => normalizeText(name) === key);
}

/** Platinum / 100% filters: when set, the game must have that achievement (both set: both). */
export function matchesAchievements(game: Game, query: Pick<LibraryQuery, 'platinum' | 'fullCompletion'>): boolean {
  return (!query.platinum || !!game.hasPlatinum) && (!query.fullCompletion || !!game.hasFullCompletion);
}

/** Status tabs that are a run's status; the others (all, backlog) are the game's. */
function runStatus(status: LibraryStatusFilter): ExperienceStatus | null {
  return status === 'ALL' || status === 'PENDIENTE' ? null : status;
}

/** Hours of `run` in the card: the ones played in `year` when the filter has one, else the whole run's. */
function scopedHours(run: RunFact, year: number | null): number {
  if (year === null) return run.hours ?? 0;
  const inYear = run.hoursByYear?.find((y) => y.year === year);
  if (inYear) return inYear.hours;
  // Older API (no hours per year), or a run with no hours: the whole run when it is the year's.
  return !run.hoursByYear?.length && run.year === year ? (run.hours ?? 0) : 0;
}

/**
 * Card copies of `games` that show only what the active run filters picked (played year, platform,
 * days or hours to finish, the status tab and the achievements): the hours of those runs and of the
 * online play that passes them (of the filter's year and platforms, when picked), and the runs'
 * rating, achievements and latest status. A game matched by its online play only changes just its
 * hours. Without run filters the game is returned as it is.
 */
export function scopeToMatchedRuns(games: readonly Game[], query: LibraryQuery, play: PlayIndex | null | undefined): Game[] {
  if (!play || !picksRuns(query.play, query.platforms)) return [...games];
  const filters = query.play ?? NO_PLAY_FILTERS;
  const traits: RunTraits = { status: runStatus(query.status), platinum: query.platinum, fullCompletion: query.fullCompletion };
  return games.map((game) => {
    const facts = play.get(game.id);
    if (!facts) return game;
    const runs = facts.runs.filter((run) => runMatches(run, filters, query.platforms, traits));
    const onlineHours = matchedOnlineHours(facts, filters, query.platforms, traits);
    if (!runs.length) return onlineHours === null ? game : { ...game, totalHours: onlineHours };
    const latest = runs.reduce((a, b) => (b.experienceId > a.experienceId ? b : a));
    const ratings = runs.map((run) => run.rating).filter((r): r is number => r !== null && r !== undefined);
    const knowsRatings = runs.every((run) => run.rating !== undefined);
    return {
      ...game,
      totalHours: runs.reduce((sum, run) => sum + scopedHours(run, filters.year), onlineHours ?? 0),
      ...(knowsRatings && {
        averageRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
        bestRating: ratings.length ? Math.max(...ratings) : null,
      }),
      hasPlatinum: runs.some((run) => run.platinum ?? game.hasPlatinum ?? false),
      hasFullCompletion: runs.some((run) => run.fullCompletion ?? game.hasFullCompletion ?? false),
      lastExperienceStatus: latest.status,
      lastExperiencePostgame: latest.postgame ?? game.lastExperiencePostgame,
    };
  });
}

/** The run filters, with the achievements and `status` on the same run. */
function matchesRuns(
  game: Game,
  query: LibraryQuery,
  play: PlayIndex | null | undefined,
  status: ExperienceStatus | null = null,
): boolean {
  const filters = query.play ?? NO_PLAY_FILTERS;
  // Platforms only and no facts (loading failed): the game's own data decides.
  if (!play && !hasPlayFilters(filters)) return true;
  const traits: RunTraits = { status, platinum: query.platinum, fullCompletion: query.fullCompletion };
  return matchesPlay(play?.get(game.id), filters, query.platforms, traits);
}

/** The status tab; with filters that pick runs (played year, platform...), a run status is asked of those runs. */
export function matchesLibraryStatus(
  game: Game,
  status: LibraryStatusFilter,
  query: LibraryQuery,
  play?: PlayIndex | null,
): boolean {
  const ofRun = runStatus(status);
  return ofRun && play && picksRuns(query.play, query.platforms)
    ? matchesRuns(game, query, play, ofRun)
    : matchesStatus(game, status);
}

/**
 * Text, platform, genre, category, developer, publisher, achievement, release decade and run filters:
 * everything except the status tab. Active run filters need `play` (a game missing from it fails).
 */
export function matchesPanelFilters(game: Game, query: LibraryQuery, play?: PlayIndex | null): boolean {
  return (
    matchesText(game, query.text) &&
    matchesDecade(game, query.decade) &&
    matchesReleaseYear(game, query.released) &&
    matchesRuns(game, query, play) &&
    matchesAchievements(game, query) &&
    matchesRating(game, query.rating) &&
    matchesPlatforms(game, query.platforms) &&
    matchesGenres(game, query.genres) &&
    matchesCategory(game, query.category) &&
    matchesName(game.developer, query.developers) &&
    matchesName(game.publisher, query.publishers)
  );
}

/**
 * Number of filters set in the filter panel (category, each platform, genre, developer and
 * publisher, platinum, 100%) or by a stats link (release decade, run filters).
 */
export function panelFilterCount(
  query: Pick<
    LibraryQuery,
    'category' | 'platforms' | 'genres' | 'developers' | 'publishers' | 'platinum' | 'fullCompletion' | 'decade' | 'released' | 'play' | 'rating'
  >,
): number {
  return (
    (query.rating ? 1 : 0) +
    (query.decade !== null && query.decade !== undefined ? 1 : 0) +
    (query.released !== null && query.released !== undefined ? 1 : 0) +
    playFilterCount(query.play ?? NO_PLAY_FILTERS) +
    (query.category && query.category !== 'ALL' ? 1 : 0) +
    (query.platinum ? 1 : 0) +
    (query.fullCompletion ? 1 : 0) +
    (query.platforms?.length ?? 0) +
    (query.genres?.length ?? 0) +
    (query.developers?.length ?? 0) +
    (query.publishers?.length ?? 0)
  );
}

/**
 * Distinct non-blank values of a game field (developer or publisher), trimmed, sorted for Spanish.
 * Values differing only in case or accents collapse into the first one seen.
 */
export function libraryNames(games: readonly Game[], pick: (game: Game) => string | null | undefined): string[] {
  const byKey = new Map<string, string>();
  for (const game of games) {
    const name = cleanName(pick(game) ?? '');
    const key = normalizeText(name);
    if (key && !byKey.has(key)) {
      byKey.set(key, name);
    }
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true }));
}

/** Genres present in the games, distinct, by display name (the options of the genre filter). */
export function libraryGenres(
  games: readonly Game[],
  format: (name: string) => string,
): { id: number; label: string }[] {
  const byId = new Map<number, string>();
  for (const genre of games.flatMap((g) => g.genres ?? [])) {
    byId.set(genre.id, format(genre.name));
  }
  return [...byId].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

export function matchesCategory(game: Game, category: LibraryCategoryFilter | undefined): boolean {
  return !category || category === 'ALL' || game.category === category;
}

/** Announced game whose release date (`yyyy-MM-dd`) is still ahead of `today`. */
export function isUpcoming(game: Pick<Game, 'releaseDate'>, today: string = todayIso()): boolean {
  return !!game.releaseDate && game.releaseDate.slice(0, 10) > today;
}

/** The search box matches the game's name, developer or publisher. */
export function matchesText(game: Game, text: string): boolean {
  const needle = normalizeText(text);
  return (
    !needle ||
    [game.name, game.developer, game.publisher].some(
      (value) => !!value && normalizeText(value).includes(needle),
    )
  );
}

/** Count per status tab, for the given (already filtered) games. */
export function countByStatus(
  games: readonly Game[],
  matches: (game: Game, status: LibraryStatusFilter) => boolean = matchesStatus,
): Record<LibraryStatusFilter, number> {
  const counts = Object.fromEntries(LIBRARY_STATUS_FILTERS.map((s) => [s, 0])) as Record<
    LibraryStatusFilter,
    number
  >;
  for (const game of games) {
    for (const status of LIBRARY_STATUS_FILTERS) {
      if (matches(game, status)) {
        counts[status]++;
      }
    }
  }
  return counts;
}

const byName = (a: Game, b: Game) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

/**
 * Missing values (null) always last, whatever the direction; between two present values `compare`
 * decides, flipped when reversed; ties and two missing values by name.
 */
function nullsLast<V>(pick: (g: Game) => V | null | undefined, compare: (a: V, b: V) => number) {
  return (reverse: boolean) =>
    (a: Game, b: Game): number => {
      const va = pick(a) ?? null;
      const vb = pick(b) ?? null;
      if (va === null && vb === null) {
        return byName(a, b);
      }
      if (va === null) {
        return 1;
      }
      if (vb === null) {
        return -1;
      }
      const order = compare(va, vb);
      return reverse ? -order : order;
    };
}

/** Descending by a nullable number (ascending when reversed), ties by name. */
const byNumberDesc = (pick: (g: Game) => number | null | undefined) =>
  nullsLast(pick, (va: number, vb: number) => vb - va || 0);

/** Sortable `yyyy-MM-dd` for "last played": the exact date, else the end of `lastPlayedYear`. */
export function lastPlayedKey(game: Game): string | null {
  if (game.lastPlayedAt) {
    return game.lastPlayedAt.slice(0, 10);
  }
  return game.lastPlayedYear != null ? `${String(game.lastPlayedYear).padStart(4, '0')}-12-31` : null;
}

const recentKey = (g: Game): string | null => lastPlayedKey(g);

const COMPARATORS: Record<LibrarySort, (reverse: boolean) => (a: Game, b: Game) => number> = {
  // Most recent `lastPlayedAt` first; games without it fall back to `lastPlayedYear`
  // (compared as the year's last day), then most recently updated, then name.
  recent: nullsLast(recentKey, (ka: string, kb: string) => kb.localeCompare(ka)),
  name: (reverse) => (a, b) => (reverse ? byName(b, a) : byName(a, b)),
  rating: byNumberDesc(gameRating),
  hours: byNumberDesc((g) => (g.totalHours ? g.totalHours : null)),
};

/** Tie-breaks of the recent sort between two played games with the same day (or year). */
function recentTieBreak(a: Game, b: Game, reverse: boolean): number {
  const order = (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || byName(a, b);
  return reverse ? -order : order;
}

/**
 * Which way a sort runs, for its arrow (↓ / ↑) and `aria-sort`: the latest, best rated and longest
 * first are descending, A to Z ascending; reversed, the other way.
 */
export function sortDirection(sort: LibrarySort, reverse: boolean): 'ascending' | 'descending' {
  return (sort !== 'name') !== reverse ? 'descending' : 'ascending';
}

export function sortGames(games: readonly Game[], sort: LibrarySort, reverse = false): Game[] {
  const compare = COMPARATORS[sort](reverse);
  return [...games].sort((a, b) => {
    const order = compare(a, b);
    if (sort !== 'recent' || order !== 0) return order;
    const ka = recentKey(a);
    if (ka === null) return order;
    return recentTieBreak(a, b, reverse);
  });
}

export function filterGames(
  games: readonly Game[],
  query: LibraryQuery,
  play?: PlayIndex | null,
): Game[] {
  return sortGames(
    games.filter((g) => matchesPanelFilters(g, query, play) && matchesLibraryStatus(g, query.status, query, play)),
    query.sort,
    query.reverse ?? false,
  );
}

export interface Page<T> {
  items: T[];
  /** 1-based page actually shown (clamped to the available range). */
  page: number;
  totalPages: number;
  total: number;
}

export function paginate<T>(items: readonly T[], page: number, pageSize = LIBRARY_PAGE_SIZE): Page<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  const start = (current - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page: current, totalPages, total: items.length };
}

export function parseStatusFilter(value: string | null): LibraryStatusFilter {
  return (LIBRARY_STATUS_FILTERS as readonly string[]).includes(value ?? '')
    ? (value as LibraryStatusFilter)
    : 'ALL';
}

/** `rev=1`: the sort runs the other way. */
export function parseReverse(value: string | null): boolean {
  return value === '1';
}

export function parseSort(value: string | null): LibrarySort {
  return (LIBRARY_SORTS as readonly string[]).includes(value ?? '') ? (value as LibrarySort) : 'recent';
}

/** How the library lays out its games: rows, or a grid of box-art posters (the default). */
export type LibraryView = 'list' | 'grid';

/** localStorage key of the library view (per device). */
export const LIBRARY_VIEW_KEY = 'pytra_library_view';

export function parseLibraryView(value: string | null): LibraryView {
  return value === 'list' ? 'list' : 'grid';
}

/**
 * Groups the library orders its (already sorted) results by, in this order: games with a play date
 * (a year is enough), online games (ONLINE, or HYBRID never played as a run), whose activity is tracked
 * through online playtime, and games without dates or without runs.
 */
export type LibrarySectionId = 'dated' | 'online' | 'undated';

export const LIBRARY_SECTIONS: readonly LibrarySectionId[] = ['dated', 'online', 'undated'];

export function librarySectionOf(game: Game): LibrarySectionId {
  if (game.category === 'ONLINE' || isOnlineOnly(game)) return 'online';
  return lastPlayedKey(game) !== null ? 'dated' : 'undated';
}

/**
 * Results in LIBRARY_SECTIONS order, each group keeping the incoming order. Only the default sort
 * groups them: a sort the user picks (name, rating, hours) rules the whole list.
 */
export function orderLibraryResults(games: readonly Game[], sort: LibrarySort): Game[] {
  if (sort !== 'recent') return [...games];
  return LIBRARY_SECTIONS.flatMap((id) => games.filter((game) => librarySectionOf(game) === id));
}

/** Most ids a list filter keeps from the URL (anything longer is not a hand-made link). */
const MAX_FILTER_IDS = 30;

/**
 * Comma-separated catalog ids from the URL (`platform=3,14`; a single id from older links works too):
 * positive integers only, normalized, distinct, in order. Anything else is dropped.
 */
export function parseIdList(value: string | null): number[] {
  const ids = (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^\d{1,9}$/.test(part))
    .map(Number)
    .filter((n) => n > 0);
  return [...new Set(ids)].slice(0, MAX_FILTER_IDS);
}

/**
 * Drops filter ids the library does not have (a stale `?genre=999` from an old link or a deleted
 * genre), so they neither empty the list nor count as active filters. Keeps the order.
 */
export function pruneIds<T extends number | string>(ids: readonly T[], known: Iterable<T>): T[] {
  const valid = new Set(known);
  return ids.filter((id) => valid.has(id));
}

/** URL form of an id list; null (param removed) when empty. */
export function serializeIdList(ids: readonly (number | string)[]): string | null {
  return ids.length ? ids.join(',') : null;
}

/** Most characters a developer / publisher name keeps from the URL. */
const MAX_NAME_LENGTH = 100;

/** Trimmed, single-spaced name without control characters. */
function cleanName(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Developer / publisher names from repeated URL params (`dev=Nintendo&dev=Capcom`): cleaned,
 * non-blank, at most MAX_NAME_LENGTH characters, distinct (accent/case-insensitive), in order,
 * capped like the id lists. Anything else is dropped.
 */
export function parseNameList(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of values) {
    const name = cleanName(raw);
    const key = normalizeText(name);
    if (!key || name.length > MAX_NAME_LENGTH || seen.has(key)) {
      continue;
    }
    seen.add(key);
    names.push(name);
    if (names.length === MAX_FILTER_IDS) {
      break;
    }
  }
  return names;
}

/**
 * Keeps the names the library has (accent/case-insensitive), spelled as the library spells them,
 * in order; drops the rest (stale links), like pruneIds.
 */
export function pruneNames(names: readonly string[], known: readonly string[]): string[] {
  const byKey = new Map(known.map((name) => [normalizeText(name), name]));
  return names.flatMap((name) => {
    const match = byKey.get(normalizeText(name));
    return match === undefined ? [] : [match];
  });
}

/** URL form of a name list (one repeated param per name); null (param removed) when empty. */
export function serializeNameList(names: readonly string[]): string[] | null {
  return names.length ? [...names] : null;
}

export function parseCategoryFilter(value: string | null): LibraryCategoryFilter {
  return (LIBRARY_CATEGORY_FILTERS as readonly string[]).includes(value ?? '') ? (value as LibraryCategoryFilter) : 'ALL';
}

/** On/off URL flag (`platinum=1`): only `1` turns it on. */
export function parseFlag(value: string | null): boolean {
  return value === '1';
}

/** URL form of an on/off flag; null (param removed) when off. */
export function serializeFlag(on: boolean): string | null {
  return on ? '1' : null;
}

export function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/**
 * What a library row says next to its status dot: the last run's status; for ONLINE games just the
 * hours played (their badge already says "Online"); "Online" for HYBRID games without runs; else "no runs".
 */
export type LibraryStatusLine = 'status' | 'played' | 'online' | 'noRuns';

export function libraryStatusLine(game: Game): LibraryStatusLine {
  if (game.lastExperienceStatus) return 'status';
  if (game.category === 'ONLINE') return 'played';
  return isOnlineOnly(game) ? 'online' : 'noRuns';
}

/**
 * Coloured status line of a library card or phone row: its i18n label, text and dot classes (the run
 * status pill tones; neutral for the backlog), and whether the run is in its postgame (shown as the
 * Postgame pill). Null for ONLINE games without runs: they only show their hours.
 */
export interface LibraryStatusBadge {
  label: string;
  text: string;
  dot: string;
  postgame: boolean;
}

export function libraryStatusBadge(game: Game): LibraryStatusBadge | null {
  const status = game.lastExperienceStatus;
  if (status) {
    const tone = STATUS_TONES[status];
    return { label: `status.${status}`, text: tone.icon, dot: tone.dot, postgame: isInPostgame(game) };
  }
  if (libraryStatusLine(game) === 'played') return null;
  const label = noRunsLabel(game);
  if (label === 'library.backlog') return { label, text: 'text-neutral', dot: 'bg-neutral', postgame: false };
  if (label === 'library.online') return { label, text: 'text-brand-light', dot: 'bg-brand-light', postgame: false };
  return { label, text: 'text-muted', dot: 'border border-faint', postgame: false };
}

/** The status a library row shows: the game's last run, or null when it has none. */
export function rowStatus(game: Game): ExperienceStatus | null {
  return game.lastExperienceStatus ?? null;
}

/**
 * A game's rating wherever the app shows or ranks games: the mean of its rated runs and online
 * rating. An older API without `averageRating` falls back on the best one.
 */
export function gameRating(game: Pick<Game, 'averageRating' | 'bestRating'>): number | null {
  return game.averageRating ?? game.bestRating ?? null;
}

/** A game rating range, half points from 0 to 10; `max` null means open-ended. */
export interface RatingRange {
  min: number;
  max: number | null;
}

const RATING_VALUE = String.raw`(10|\d)(?:\.(0|5))?`;
const RATING_RANGE = new RegExp(`^${RATING_VALUE}-(?:${RATING_VALUE})?$`);

/** `rating=7-8.5` / `rating=9-`: half points between 0 and 10, `min <= max`; anything else is null. */
export function parseRatingRange(value: string | null | undefined): RatingRange | null {
  const match = RATING_RANGE.exec(value ?? '');
  if (!match) return null;
  const min = Number(`${match[1]}.${match[2] ?? 0}`);
  const max = match[3] !== undefined ? Number(`${match[3]}.${match[4] ?? 0}`) : null;
  if (min > 10 || (max !== null && (max > 10 || max < min))) return null;
  return { min, max };
}

/** URL form of a rating range (`7-8.5`, `9-`); null (param removed) when it lets every rating through. */
export function serializeRatingRange(range: RatingRange | null | undefined): string | null {
  if (!range || (range.min <= 0 && range.max === null)) return null;
  return `${range.min}-${range.max ?? ''}`;
}

/** Inside the rating range (both ends included); with a range set, unrated games are out. */
export function matchesRating(game: Pick<Game, 'averageRating' | 'bestRating'>, range: RatingRange | null | undefined): boolean {
  if (!range) return true;
  const rating = gameRating(game);
  return rating !== null && rating >= range.min && (range.max === null || rating <= range.max);
}
