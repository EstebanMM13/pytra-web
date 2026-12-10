import { DropdownOption } from '../../shared/ui/dropdown';

/** How a ranking computed in the API or the logic files orders its list. */
export type RankingMode = 'hours' | 'rating';

/** What a ranking page can be ordered by ("Ordenar por"); each page offers the ones its data supports. */
export type RankingSort = RankingMode | 'runs' | 'games' | 'recent';

/** The "Ordenar por" options of a ranking page, in the given order. */
export function sortOptions<T extends RankingSort>(sorts: readonly T[]): DropdownOption<T>[] {
  return sorts.map((sort) => ({ value: sort, label: `stats.rankings.sort.${sort}` }));
}
