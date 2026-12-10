import { SegmentedOption } from '../../shared/ui/segmented';

/** How a ranking orders its list. */
export type RankingMode = 'hours' | 'rating';

export const RANKING_OPTIONS: readonly SegmentedOption<RankingMode>[] = [
  { value: 'hours', label: 'stats.rankings.byHours' },
  { value: 'rating', label: 'stats.rankings.byRating' },
];
