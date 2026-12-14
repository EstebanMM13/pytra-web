import { Game } from '../../core/models/game.model';
import { SagaStat } from '../../core/models/stats.model';
import { gameGroupFigures } from '../sagas/saga.logic';
import { RankingMode } from './stats-ranking';

/** A saga's progress as the sagas page counts it (played games of its reviewed games). */
export interface SagaProgress {
  sagaId: number;
  name: string;
  played: number;
  total: number;
  hours: number;
  /** Mean rating of its rated games; null when none is. */
  avgRating: number | null;
}

/** What the sagas add up to, and the two that stand out. */
export interface SagaInsights {
  /** Every game played. */
  complete: number;
  /** Some games played, some not. */
  inProgress: number;
  /** No game played yet. */
  notStarted: number;
  /** The unfinished saga with the most of its games played (by share, then by size, then by name). */
  closest: SagaProgress | null;
  /** The saga with the most hours (ties by name). */
  longest: SagaProgress | null;
}

/** One computation per library list: several pages read the same list. */
const progressCache = new WeakMap<readonly Game[], SagaProgress[]>();

/**
 * Each saga's progress, grouped from the library's games with the sagas page's figures
 * (`gameGroupFigures`: games pending review are left out). A saga whose games are all pending
 * review has no reviewed game and is left out here, while the sagas page still lists it (empty).
 * Memoised per list instance.
 */
export function sagaProgress(games: readonly Game[]): SagaProgress[] {
  const cached = progressCache.get(games);
  if (cached) return cached;
  const groups = new Map<number, Game[]>();
  for (const game of games) {
    if (game.sagaId === null) continue;
    const group = groups.get(game.sagaId) ?? [];
    group.push(game);
    groups.set(game.sagaId, group);
  }
  const progress = [...groups]
    .map(([sagaId, group]) => {
      const figures = gameGroupFigures(group);
      return {
        sagaId,
        name: group[0].sagaName ?? '',
        played: figures.played,
        total: figures.total,
        hours: figures.hours,
        avgRating: figures.avgRating,
      };
    })
    .filter((saga) => saga.total > 0);
  progressCache.set(games, progress);
  return progress;
}

const byName = (a: SagaProgress, b: SagaProgress): number =>
  a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) || a.sagaId - b.sagaId;

/** The sagas with hours (or with a rating, by rating), best first; ties by name. */
/**
 * `sagas` limited to those played in a year, with that year's hours (`yearSagas`, from
 * `/stats/by-saga?year=`). Their progress (played of total) and rating stay the library's.
 */
export function sagasInYear(sagas: readonly SagaProgress[], yearSagas: readonly SagaStat[]): SagaProgress[] {
  const hours = new Map<number, number>();
  for (const saga of yearSagas) if (saga.sagaId !== null) hours.set(saga.sagaId, saga.totalHours);
  return sagas.filter((saga) => hours.has(saga.sagaId)).map((saga) => ({ ...saga, hours: hours.get(saga.sagaId)! }));
}

export function rankSagas(sagas: readonly SagaProgress[], mode: RankingMode): SagaProgress[] {
  return mode === 'rating'
    ? sagas.filter((s) => s.avgRating !== null).sort((a, b) => b.avgRating! - a.avgRating! || b.hours - a.hours || byName(a, b))
    : sagas.filter((s) => s.hours > 0).sort((a, b) => b.hours - a.hours || byName(a, b));
}

export function sagaInsights(sagas: readonly SagaProgress[]): SagaInsights {
  const unfinished = sagas.filter((s) => s.played > 0 && s.played < s.total);
  const closest =
    [...unfinished].sort((a, b) => b.played / b.total - a.played / a.total || b.total - a.total || byName(a, b))[0] ?? null;
  const longest = rankSagas(sagas, 'hours')[0] ?? null;
  return {
    complete: sagas.filter((s) => s.played === s.total).length,
    inProgress: unfinished.length,
    notStarted: sagas.filter((s) => s.played === 0).length,
    closest,
    longest,
  };
}
