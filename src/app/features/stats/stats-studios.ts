import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import {
  DEVELOPER_MIN_RATED_GAMES,
  DEVELOPER_RANKING_LIMIT,
  StatsService,
} from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { RankingMode, sortOptions } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { statsSection } from './stats-section';
import { developerCovers, developerKey, publisherCovers, ratingShare, shares } from './stats.logic';

/** Whose studios the page ranks: the games' developers or their publishers (`?by=publisher`). */
export type StudioKind = 'developer' | 'publisher';

const KINDS: readonly { value: StudioKind; label: string }[] = [
  { value: 'developer', label: 'stats.studios.kindDevelopers' },
  { value: 'publisher', label: 'stats.studios.kindPublishers' },
];

/** Translation keys that change with the studio kind. */
const KIND_TEXT = {
  developer: {
    list: 'stats.studios.developers',
    unit: 'stats.rankings.unit.developers',
    threshold: 'stats.studios.threshold',
    empty: 'stats.studios.empty',
    noRated: 'stats.studios.noRated',
  },
  publisher: {
    list: 'stats.studios.publishers',
    unit: 'stats.rankings.unit.publishers',
    threshold: 'stats.studios.publisherThreshold',
    empty: 'stats.studios.publisherEmpty',
    noRated: 'stats.studios.publisherNoRated',
  },
} as const;

/** Router commands of the studio detail page (the name goes in `?name=`). */
const STUDIO_LINK: readonly string[] = ['/stats/studio'];

/**
 * Studios section (`/stats/studios`, all time): developers or publishers (a selector kept in
 * `?by=`) in a table by hours or by rating (only those with enough rated games), each with its
 * most played game's cover. Each studio opens its studio page.
 * Release decades live in their own section (`/stats/eras`).
 */
@Component({
  selector: 'app-stats-studios',
  imports: [
    Navbar,
    TranslatePipe,
    TranslatePluralPipe,
    Skeleton,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsRankingTable,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-studios.html',
})
export class StatsStudios {
  protected readonly card = STATS_CARD;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly sortOptions = sortOptions(['hours', 'rating']);
  protected readonly ranking = signal<RankingMode>('hours');
  protected readonly columns = rankingColumns(['hours', 'rating', 'games']);
  protected readonly preview = STATS_LIST_PREVIEW;
  protected readonly kinds = KINDS;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly kind = toSignal(
    this.route.queryParamMap.pipe(map((params): StudioKind => (params.get('by') === 'publisher' ? 'publisher' : 'developer'))),
    { initialValue: 'developer' as StudioKind },
  );
  protected readonly text = computed(() => KIND_TEXT[this.kind()]);

  // All-time data: the year param is ignored.
  private readonly developers = statsSection(() =>
    // Same parameters as the hub teaser: one shared cache entry.
    this.stats.getByDeveloper(DEVELOPER_RANKING_LIMIT, DEVELOPER_MIN_RATED_GAMES),
  );
  private readonly publishers = statsSection(() => this.stats.getByPublisher(DEVELOPER_RANKING_LIMIT, DEVELOPER_MIN_RATED_GAMES));
  protected readonly section = computed(() => (this.kind() === 'publisher' ? this.publishers : this.developers));
  protected readonly state = computed(() => this.section().state());
  private readonly library = statsLibrary();

  /** The most played game's cover per studio of the picked kind, indexed once per library load. */
  private readonly coverIndex = computed(() =>
    this.kind() === 'publisher' ? publisherCovers(this.library() ?? [], 1) : developerCovers(this.library() ?? [], 1),
  );

  protected setKind(kind: StudioKind): void {
    if (kind === this.kind()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { by: kind === 'publisher' ? 'publisher' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Query params of a studio's page: its name, and the kind for publishers. */
  private studioParams(name: string): Record<string, string> {
    return this.kind() === 'publisher' ? { name, by: 'publisher' } : { name };
  }

  /** The picked ranking's studios (by hours, or by rating among those with enough rated games). */
  private readonly ranked = computed(() => {
    const developers = this.state().data;
    if (!developers) return [];
    return this.ranking() === 'hours' ? developers.topByHours : developers.topByRating;
  });

  protected readonly developerRows = computed<RankingRow[]>(() => {
    const format = this.format;
    const byHours = this.ranking() === 'hours';
    const ranked = this.ranked();
    const ratios = shares(ranked.map((d) => d.hours));
    return ranked.map((d, i) => ({
      key: d.developer,
      name: d.developer,
      detail: d.ratedGameCount > 0 ? format.plural('stats.studios.rated', d.ratedGameCount) : null,
      share: byHours ? ratios[i] : ratingShare(d.averageRating),
      cells: {
        hours: format.hours(d.hours),
        rating: d.averageRating !== null ? format.rating(d.averageRating) : null,
        games: String(d.gameCount),
      },
      link: STUDIO_LINK,
      queryParams: this.studioParams(d.developer),
      cover: this.coverIndex().get(developerKey(d.developer))?.[0] ?? null,
    }));
  });
}
