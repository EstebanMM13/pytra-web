/** Short gems as the API ranks them: game rating at least this (stored 0-10 scale)... */
export const SHORT_GEM_MIN_RATING = 8;
/** ...over at most this many total hours. */
export const SHORT_GEM_MAX_HOURS = 15;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whole days a pending game has waited: from `since` (a local ISO date-time, as the API sends
 * it) to `now`, never negative.
 */
export function waitingDays(since: string, now: Date): number {
  const start = new Date(since);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / DAY_MS));
}

/** A game of the backlog with how long it has waited. */
export interface WaitingGame {
  gameId: number;
  gameName: string;
  pendingSince: string;
  days: number;
}

/**
 * The games waiting longest in the backlog (the API sends them oldest first), with their waiting days:
 * the library's "longest pending" card and the dashboard's "Waiting in your list". `limit` keeps the first ones.
 */
export function longestWaiting(
  pending: readonly { gameId: number; gameName: string; pendingSince: string }[],
  now: Date,
  limit = Infinity,
): WaitingGame[] {
  return pending.slice(0, limit).map((g) => ({
    gameId: g.gameId,
    gameName: g.gameName,
    pendingSince: g.pendingSince,
    days: waitingDays(g.pendingSince, now),
  }));
}

