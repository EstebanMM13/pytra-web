import { Game } from '../../../core/models/game.model';
import { normalizeText } from '../../games/library.logic';
import { SyncSource } from '../sync.logic';

/** What the pending list shows of a game, whichever integration imported it. */
export interface PendingItem<G extends Game = Game> {
  /** The integration that imported it. */
  source: SyncSource;
  game: G;
  hours: number;
  /** ISO instant of the last session on the platform. */
  lastPlayedAt: string | null;
  /** Console of the imported title, when the integration has several. */
  badge: string | null;
  /** IGDB was not asked about it yet: its cover and data may still change. */
  metadataPending: boolean;
}

/** Identifies a pending game across platforms. */
export const pendingKey = (item: PendingItem): string => `${item.source}:${item.game.id}`;

/** Which platform's games the review list shows. */
export type PendingFilter = 'all' | SyncSource;

export type PendingSort = 'hours' | 'recent' | 'name';

const byName = (a: PendingItem, b: PendingItem) =>
  a.game.name.localeCompare(b.game.name, undefined, { sensitivity: 'base' });

/** Never-played games sort last. */
const lastSession = (item: PendingItem) => (item.lastPlayedAt ? Date.parse(item.lastPlayedAt) : -Infinity);

const COMPARE: Record<PendingSort, (a: PendingItem, b: PendingItem) => number> = {
  hours: (a, b) => b.hours - a.hours || byName(a, b),
  recent: (a, b) => {
    const [left, right] = [lastSession(a), lastSession(b)];
    return left === right ? byName(a, b) : right > left ? 1 : -1;
  },
  name: byName,
};

/** The pending games matching `query` (forgiving on case and accents), in `sort` order. */
export function visiblePending<G extends Game>(
  items: readonly PendingItem<G>[],
  query: string,
  sort: PendingSort,
): PendingItem<G>[] {
  const needle = normalizeText(query);
  return items.filter((item) => normalizeText(item.game.name).includes(needle)).sort(COMPARE[sort]);
}

/**
 * How ready the first page is while IGDB fills it; null once it can be shown. The API looks games up
 * most played first, the default order here, so only that order is worth waiting for: any other would
 * hold the list for most of the fill.
 */
export function firstPageProgress(
  matches: readonly PendingItem[],
  query: string,
  sort: PendingSort,
  pageSize: number,
): { ready: number; total: number } | null {
  if (query.trim() !== '' || sort !== 'hours') return null;
  // Unplayed games have no place in the fill's order: any of them could be the last one looked up.
  const page = matches.slice(0, pageSize).filter((item) => item.hours > 0);
  const ready = page.filter((item) => !item.metadataPending).length;
  return ready === page.length ? null : { ready, total: page.length };
}
