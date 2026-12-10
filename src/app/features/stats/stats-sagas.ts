import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { GameService } from '../../core/services/game.service';
import { Navbar } from '../../shared/navbar/navbar';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { RankingSort, sortOptions } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingColumnKey, RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { SagaProgress, rankSagas, sagaProgress } from './stats-sagas.logic';
import { statsSection } from './stats-section';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { ratingShare, shares, topCovers } from './stats.logic';

/** The orders the sagas ranking offers. */
const SAGA_SORTS = ['hours', 'rating', 'recent'] as const satisfies readonly RankingSort[];
type SagaSort = (typeof SAGA_SORTS)[number];

/** The table column each order ranks by. */
const SORT_COLUMN: Record<SagaSort, RankingColumnKey> = { hours: 'hours', rating: 'rating', recent: 'last' };

/** What a saga's games add up to in the library, beyond its progress: runs and the last year played. */
interface SagaActivity {
  runs: number;
  last: number | null;
}

/**
 * Sagas ranking (`/stats/sagas`, all time): every saga in a table by hours, by rating or by the
 * last year one of its games was played, from the library list. Each opens its saga; the sagas
 * themselves are managed in the library (`/sagas`).
 */
@Component({
  selector: 'app-stats-sagas',
  imports: [
    Navbar,
    TranslatePipe,
    Skeleton,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsRankingTable,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-sagas.html',
})
export class StatsSagas {
  protected readonly card = STATS_CARD;
  protected readonly preview = STATS_LIST_PREVIEW;
  protected readonly sortOptions = sortOptions(SAGA_SORTS);
  protected readonly ranking = signal<SagaSort>('hours');
  protected readonly columns = rankingColumns(['hours', 'rating', 'runs', 'last']);
  protected readonly sortColumn = computed(() => SORT_COLUMN[this.ranking()]);
  private readonly games = inject(GameService);
  private readonly format = statsFormat();
  protected readonly section = statsSection(() => this.games.findAll());
  protected readonly state = this.section.state;

  /** Runs and last year played per saga, one pass per library list. */
  private readonly activity = computed(() => {
    const bySaga = new Map<number, SagaActivity>();
    for (const game of this.state().data ?? []) {
      if (game.sagaId === null) continue;
      const entry = bySaga.get(game.sagaId) ?? { runs: 0, last: null };
      entry.runs += game.experienceCount ?? 0;
      if (game.lastPlayedYear && (entry.last === null || game.lastPlayedYear > entry.last)) entry.last = game.lastPlayedYear;
      bySaga.set(game.sagaId, entry);
    }
    return bySaga;
  });

  /** The sagas in the picked order: by hours or rating (see `rankSagas`), or the last played first. */
  private readonly ranked = computed<SagaProgress[]>(() => {
    const sagas = sagaProgress(this.state().data ?? []);
    const sort = this.ranking();
    if (sort !== 'recent') return rankSagas(sagas, sort);
    const last = (s: SagaProgress) => this.activity().get(s.sagaId)?.last ?? null;
    return sagas.filter((s) => last(s) !== null).sort((a, b) => last(b)! - last(a)! || b.hours - a.hours || a.sagaId - b.sagaId);
  });

  protected readonly rows = computed<RankingRow[]>(() => {
    const format = this.format;
    const sort = this.ranking();
    const sagas = this.ranked();
    const ratios = shares(sagas.map((s) => s.hours));
    return sagas.map((s, i) => {
      const activity = this.activity().get(s.sagaId);
      return {
        key: s.sagaId,
        name: s.name,
        detail: format.text('stats.sagas.played', { played: s.played, total: s.total }),
        share: sort === 'rating' ? ratingShare(s.avgRating) : sort === 'recent' ? null : ratios[i],
        cells: {
          hours: s.hours > 0 ? format.hours(s.hours) : null,
          rating: s.avgRating !== null ? format.rating(s.avgRating) : null,
          runs: activity?.runs ? String(activity.runs) : null,
          last: activity?.last ? String(activity.last) : null,
        },
        link: ['/sagas', s.sagaId],
        cover: topCovers(this.state().data ?? [], (g) => g.sagaId === s.sagaId, 1)[0] ?? null,
      };
    });
  });
}
