import type { MostPlayedGame } from '../../core/models/stats.model';

/**
 * The "All" most played list: the single player (runs) and online lists merged, each game once with
 * both sides' hours (a hybrid game sums its runs and its online play), most hours first; ties keep
 * the single player order. Never changes its inputs.
 */
export function mergePlayModes(single: readonly MostPlayedGame[], online: readonly MostPlayedGame[]): MostPlayedGame[] {
  const byGame = new Map<number, MostPlayedGame>();
  for (const game of [...single, ...online]) {
    const row = byGame.get(game.gameId);
    if (row) row.totalHours += game.totalHours;
    else byGame.set(game.gameId, { gameId: game.gameId, gameName: game.gameName, totalHours: game.totalHours });
  }
  return [...byGame.values()].sort((a, b) => b.totalHours - a.totalHours);
}
