import { HttpErrorResponse } from '@angular/common/http';
import { EnrichmentProgress } from '../../core/models/enrichment.model';
import { Experience } from '../../core/models/experience.model';

export type { EnrichmentProgress };

/** Platform integrations on the Sync page that import games for review. */
export type SyncSource = 'steam' | 'psn';

export function apiCode(err: HttpErrorResponse): string {
  const message = (err.error as { message?: unknown } | null)?.message;
  return typeof message === 'string' ? message : '';
}

/** Own-property lookup, so inputs like "constructor" never resolve to prototype members. */
export function lookup(map: Record<string, string>, key: string): string | null {
  return Object.hasOwn(map, key) ? map[key] : null;
}

/**
 * The run that already holds a just-confirmed game's imported hours (SINGLEPLAYER only): the one
 * the API labelled `runLabel`, or the game's only run. Creating another run would count the hours twice.
 */
export function findImportedRun(runs: readonly Experience[], runLabel: string): Experience | null {
  return findImportedRuns(runs, runLabel)[0] ?? null;
}

/**
 * Every run that holds a just-confirmed game's imported hours (SINGLEPLAYER only): the API creates one
 * per linked console, all labelled `runLabel` (a PS4 and a PS5 run share the PlayStation label), in the
 * API's order. Falls back to the game's only run, like `findImportedRun`.
 */
export function findImportedRuns(runs: readonly Experience[], runLabel: string): Experience[] {
  const labelled = runs.filter((r) => r.runLabel === runLabel);
  if (labelled.length > 0) return labelled;
  return runs.length === 1 ? [runs[0]] : [];
}

/** Local change to a pending game, mirrored in the status counters without refetching. */
export type PendingChange = 'ignored' | 'confirmed' | 'unignored';

/** Status counters every sync integration reports. */
export interface PendingCounters {
  linkedGamesCount: number;
  pendingCount: number;
  ignoredCount: number;
}

/** Status counters after a pending game is ignored, confirmed or un-ignored (never below 0). */
export function applyPendingChange<S extends PendingCounters>(status: S, change: PendingChange): S {
  const dec = (n: number) => Math.max(0, (n ?? 0) - 1);
  switch (change) {
    case 'ignored':
      return {
        ...status,
        pendingCount: dec(status.pendingCount),
        ignoredCount: (status.ignoredCount ?? 0) + 1,
      };
    case 'confirmed':
      return {
        ...status,
        pendingCount: dec(status.pendingCount),
        linkedGamesCount: (status.linkedGamesCount ?? 0) + 1,
      };
    case 'unignored':
      return { ...status, ignoredCount: dec(status.ignoredCount) };
  }
}

/** Playtime in hours (the integrations send minutes). */
export function playtimeHours(minutes: number | null | undefined): number {
  return Math.max(0, minutes ?? 0) / 60;
}

/** Time between two refreshes of the pending list while IGDB fills it. */
export const ENRICHMENT_POLL_INTERVAL_MS = 2500;
/** Polling gives up after this long, even if the API still reports the fill as active. */
export const ENRICHMENT_POLL_MAX_MS = 3 * 60 * 1000;

/** Keep refreshing while the fill is active and the time cap is not reached. */
export function shouldKeepPolling(progress: EnrichmentProgress | null | undefined, elapsedMs: number): boolean {
  return !!progress?.active && elapsedMs < ENRICHMENT_POLL_MAX_MS;
}

/**
 * Pending list after a background refresh: the server's rows, in the server's order, minus the ones
 * the user confirmed or ignored here meanwhile (a refresh sent before that change would bring them back).
 */
export function mergePending<T extends { id: number }>(fresh: readonly T[], removedIds: ReadonlySet<number>): T[] {
  return fresh.filter((game) => !removedIds.has(game.id));
}

/**
 * Status after a background refresh. A `stale` answer (requested before a local confirm, ignore or
 * un-ignore) still brings the fill progress, but its counters predate that change: the local ones stay.
 */
export function mergePolledStatus<S extends { enrichment?: EnrichmentProgress | null }>(
  current: S | null,
  polled: S,
  stale: boolean,
): S {
  return stale && current ? { ...current, enrichment: polled.enrichment } : polled;
}

/**
 * Status right after a sync, which queues the IGDB fill: the fresh pending list can arrive before the
 * fresh status, and for that moment it must already be treated as filling. The next status has the last word.
 */
export function withFillStarting<S extends { enrichment?: EnrichmentProgress | null }>(status: S): S {
  return status.enrichment?.active ? status : { ...status, enrichment: { active: true, processed: 0, total: 0 } };
}

/** Translation params of the "filling from IGDB" indicator; null while the fill has no count yet. */
export function enrichmentCount(progress: EnrichmentProgress | null | undefined): { processed: number; total: number } | null {
  if (!progress?.active || !(progress.total > 0)) return null;
  return { processed: Math.min(progress.processed, progress.total), total: progress.total };
}

/**
 * Error key for a failed manual link to a library game: the platform's own codes keep their message (a running
 * sync also answers 409, an outage, a private profile); any other 409 means the library game already has a title
 * of that platform; a 404 on an ignored title means it left the platform library.
 */
export function manualLinkErrorKey(err: HttpErrorResponse, platformCodes: Record<string, string>, ignored: boolean): string {
  const known = lookup(platformCodes, apiCode(err));
  if (known) return known;
  if (err.status === 409) return 'sync.link.errors.taken';
  if (err.status === 404 && ignored) return 'sync.link.errors.notInLibrary';
  return 'sync.link.errors.generic';
}
