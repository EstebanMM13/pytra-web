import { PlatformStat } from '../../core/models/stats.model';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { RankingMode } from './stats-ranking';
import { RankingRow } from './stats-ranking-table';
import { GAMES_LINK, gamesLinkParams, joinParts, ratingShare, shares } from './stats.logic';

export interface PlatformBarOptions {
  format: ReturnType<typeof statsFormat>;
  colorOf: (platformId: number, color: string | null) => string;
  mode: RankingMode;
  /** The year the figures are of (rows open the library within it); null for all time. */
  year: number | null;
}

/** Platforms as ranked bars, by hours or by mean rating; each opens the library on it. */
export function platformBars(platforms: readonly PlatformStat[], { format: f, colorOf, mode, year }: PlatformBarOptions): StatsBar[] {
  const byRating = mode === 'rating';
  const ranked = byRating
    ? platforms.filter((p) => p.averageRating !== null).sort((a, b) => b.averageRating! - a.averageRating! || b.hours - a.hours)
    : platforms.filter((p) => p.hours > 0);
  const ratios = shares(ranked.map((p) => p.hours));
  return ranked.map((p, i) => ({
    key: p.platformId,
    label: f.platform(p.name),
    share: byRating ? ratingShare(p.averageRating) : ratios[i],
    figure: byRating ? f.rating(p.averageRating) : f.hours(p.hours),
    figureClass: byRating ? ratingTone(p.averageRating) : undefined,
    color: colorOf(p.platformId, p.color),
    dot: true,
    link: GAMES_LINK,
    queryParams: gamesLinkParams({ platform: p.platformId, year, sort: mode }),
    sub: byRating
      ? joinParts([f.plural('stats.ratings.count', p.ratedRunCount), p.hours > 0 ? f.hours(p.hours) : null])
      : joinParts([
          // Games, as the library lists them once the row is tapped.
          p.gameCount > 0 ? f.plural('common.games', p.gameCount) : null,
          p.completedRunCount > 0 ? f.plural('stats.platforms.completed', p.completedRunCount) : null,
          p.triedRunCount ? f.plural('stats.platforms.tried', p.triedRunCount) : null,
          p.averageRating !== null ? f.text('stats.platforms.average', { rating: f.rating(p.averageRating) }) : null,
        ]),
  }));
}

export interface PlatformRowOptions {
  format: ReturnType<typeof statsFormat>;
  colorOf: (platformId: number, color: string | null) => string;
  /** The order: hours, mean rating (rated platforms only) or runs. */
  sort: 'hours' | 'rating' | 'runs';
  /** The year the figures are of (rows open the library within it); null for all time. */
  year: number | null;
}

/**
 * Platforms as ranking table rows (hours, rating, runs and games; finished and tried runs on the
 * second line), by hours, by mean rating or by runs; each opens the library on it.
 */
export function platformRows(platforms: readonly PlatformStat[], { format: f, colorOf, sort, year }: PlatformRowOptions): RankingRow[] {
  const ranked =
    sort === 'rating'
      ? platforms.filter((p) => p.averageRating !== null).sort((a, b) => b.averageRating! - a.averageRating! || b.hours - a.hours)
      : sort === 'runs'
        ? platforms.filter((p) => p.runCount > 0).sort((a, b) => b.runCount - a.runCount || b.hours - a.hours)
        : platforms.filter((p) => p.hours > 0);
  const ratios = shares(ranked.map((p) => (sort === 'runs' ? p.runCount : p.hours)));
  return ranked.map((p, i) => ({
    key: p.platformId,
    name: f.platform(p.name),
    dot: colorOf(p.platformId, p.color),
    share: sort === 'rating' ? ratingShare(p.averageRating) : ratios[i],
    detail:
      joinParts([
        p.completedRunCount > 0 ? f.plural('stats.platforms.completed', p.completedRunCount) : null,
        p.triedRunCount ? f.plural('stats.platforms.tried', p.triedRunCount) : null,
      ]) || null,
    cells: {
      hours: p.hours > 0 ? f.hours(p.hours) : null,
      rating: p.averageRating !== null ? f.rating(p.averageRating) : null,
      runs: String(p.runCount),
      games: String(p.gameCount),
    },
    link: GAMES_LINK,
    queryParams: gamesLinkParams({ platform: p.platformId, year, sort: sort === 'rating' ? 'rating' : 'hours' }),
  }));
}
