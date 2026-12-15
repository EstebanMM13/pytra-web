import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, combineLatest, map } from 'rxjs';
import { Game } from '../../core/models/game.model';
import { SagaStat } from '../../core/models/stats.model';
import { GameService } from '../../core/services/game.service';
import { StatsService } from '../../core/services/stats.service';
import { ICONS } from '../../shared/ui/icons';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { STATS_LIST_PREVIEW, StatsBar, StatsBarList } from './stats-bar-list';
import { MAX_STACK_COVERS } from './stats-cover-stack';
import { statsFormat } from './stats-format';
import { STATS_HERO_RADIUS } from './stats-hero';
import { StatsLoadError } from './stats-load-error';
import { statsPeriodGames } from './stats-library';
import { RANKING_OPTIONS, RankingMode } from './stats-ranking';
import { rankSagas, sagaProgress, sagasInYear } from './stats-sagas.logic';
import { statsSection } from './stats-section';
import { StatsSpotlight } from './stats-spotlight';
import { CoverRef, joinParts, ratingShare, shares, topCovers, withArt } from './stats.logic';

/**
 * Sagas ranking (`/stats/collection/sagas`): the first saga of the picked order as the spotlight and
 * every saga by hours or by rating, from the library list. With a year, only the sagas played in it,
 * with that year's hours (`/stats/by-saga?year=`). Each opens its saga; the sagas themselves are
 * managed in the library (`/sagas`).
 */
@Component({
  selector: 'app-stats-sagas',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    TranslatePipe,
    SectionHeader,
    Segmented,
    Skeleton,
    StatsBarList,
    StatsLoadError,
    StatsSpotlight,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4 md:gap-6' },
  templateUrl: './stats-sagas.html',
})
export class StatsSagas {
  /** The period on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly icons = ICONS;
  protected readonly preview = STATS_LIST_PREVIEW;
  protected readonly heroRadius = STATS_HERO_RADIUS;
  protected readonly rankingOptions = RANKING_OPTIONS;
  protected readonly ranking = signal<RankingMode>('hours');
  private readonly games = inject(GameService);
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  protected readonly section = statsSection(
    (year): Observable<{ games: Game[]; yearSagas: SagaStat[] | null }> =>
      year === null
        ? this.games.findAll().pipe(map((games) => ({ games, yearSagas: null })))
        : combineLatest([this.games.findAll(), this.stats.getBySaga(year)]).pipe(
            map(([games, yearSagas]) => ({ games, yearSagas })),
          ),
    this.year,
  );
  protected readonly state = this.section.state;
  /** The games the covers come from: the ones played in the period. */
  private readonly periodGames = statsPeriodGames(
    computed(() => this.state().data?.games ?? null),
    this.year,
  );

  private readonly ranked = computed(() => {
    const data = this.state().data;
    const progress = sagaProgress(data?.games ?? []);
    return rankSagas(data?.yearSagas ? sagasInYear(progress, data.yearSagas) : progress, this.ranking());
  });

  private coversOf(sagaId: number, limit: number): CoverRef[] {
    return topCovers(this.periodGames() ?? [], (g) => g.sagaId === sagaId, limit);
  }

  private playedOf(saga: { played: number; total: number }): string {
    return this.format.text('stats.sagas.played', { played: saga.played, total: saga.total });
  }

  protected readonly rows = computed<StatsBar[]>(() => {
    const format = this.format;
    const byRating = this.ranking() === 'rating';
    const sagas = this.ranked();
    const ratios = shares(sagas.map((s) => s.hours));
    return sagas.map((s, i) => ({
      key: s.sagaId,
      label: s.name,
      share: byRating ? ratingShare(s.avgRating) : ratios[i],
      figure: byRating ? format.rating(s.avgRating) : format.hours(s.hours),
      figureClass: byRating ? ratingTone(s.avgRating) : undefined,
      sub: joinParts([this.playedOf(s), byRating && s.hours > 0 ? format.hours(s.hours) : null]),
      link: ['/sagas', s.sagaId],
      cover: this.coversOf(s.sagaId, 1)[0] ?? null,
    }));
  });

  /** The first saga of the picked order, null without one. */
  protected readonly top = computed(() => {
    const top = this.ranked()[0];
    if (!top) return null;
    const byRating = this.ranking() === 'rating';
    return {
      name: top.name,
      link: ['/sagas', top.sagaId],
      meta: this.playedOf(top),
      covers: withArt(this.coversOf(top.sagaId, MAX_STACK_COVERS)),
      figure: byRating ? this.format.rating(top.avgRating) : this.format.hours(top.hours),
      figureClass: byRating ? ratingTone(top.avgRating) : 'text-brand-light',
    };
  });
}
