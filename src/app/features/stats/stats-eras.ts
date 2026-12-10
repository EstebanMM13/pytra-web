import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW } from './stats-bar-list';
import { MIN_DECADE_RATED } from './stats-eras.logic';
import { statsFormat } from './stats-format';
import { statsLibrary } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { RankingSort, sortOptions } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { statsSection } from './stats-section';
import { GAMES_LINK, decadeParams, gamesLinkParams, ratingShare, releaseYearCovers, shares, trimEmptyEnds } from './stats.logic';

/** The orders the decades ranking offers. */
const ERA_SORTS = ['hours', 'rating', 'games'] as const satisfies readonly RankingSort[];
type EraSort = (typeof ERA_SORTS)[number];

/**
 * Eras section (`/stats/eras`, all time): the release decades in a table by hours, by rating
 * (those with enough rated games) or by games, and the release years ranked by hours. Decades open
 * the library on them; release years open the library on that year.
 */
@Component({
  selector: 'app-stats-eras',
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
  templateUrl: './stats-eras.html',
})
export class StatsEras {
  protected readonly card = STATS_CARD;
  protected readonly preview = STATS_LIST_PREVIEW;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  private readonly library = statsLibrary();

  // All-time data: the year param is ignored.
  protected readonly section = statsSection(() => this.stats.getByReleaseEra());
  protected readonly state = this.section.state;

  /** Decades from the first to the last with games. */
  private readonly decades = computed(() => trimEmptyEnds(this.state().data?.byDecade ?? [], (d) => d.gameCount));
  /** The most played game's cover per release year, one pass per library list. */
  private readonly yearCovers = computed(() => releaseYearCovers(this.library() ?? []));

  protected readonly sortOptions = sortOptions(ERA_SORTS);
  protected readonly ranking = signal<EraSort>('hours');
  protected readonly columns = rankingColumns(['hours', 'rating', 'games']);
  protected readonly minRated = MIN_DECADE_RATED;

  /** The decades with games by hours or by games, or by rating those with enough rated games. */
  protected readonly decadeRows = computed<RankingRow[]>(() => {
    const format = this.format;
    const sort = this.ranking();
    const decades = this.decades()
      .filter((d) => (sort === 'rating' ? d.averageRating !== null && d.ratedGameCount >= MIN_DECADE_RATED : d.gameCount > 0))
      .sort(
        (a, b) =>
          (sort === 'rating' ? b.averageRating! - a.averageRating! : sort === 'games' ? b.gameCount - a.gameCount : b.hours - a.hours) ||
          b.decade - a.decade,
      );
    const ratios = shares(decades.map((d) => (sort === 'games' ? d.gameCount : d.hours)));
    return decades.map((d, i) => ({
      key: d.decade,
      name: format.text('stats.decadeLabel', decadeParams(d.decade)),
      share: sort === 'rating' ? ratingShare(d.averageRating) : ratios[i],
      cells: {
        hours: format.hours(d.hours),
        rating: d.averageRating !== null ? format.rating(d.averageRating) : null,
        games: String(d.gameCount),
      },
      link: GAMES_LINK,
      queryParams: gamesLinkParams({ decade: d.decade, sort: sort === 'rating' ? 'rating' : 'hours' }),
    }));
  });

  /** Release years by hours, with their most played game's cover. */
  protected readonly yearRows = computed<RankingRow[]>(() => {
    const format = this.format;
    const years = [...(this.state().data?.byYear ?? [])].filter((y) => y.hours > 0).sort((a, b) => b.hours - a.hours || b.year - a.year);
    const ratios = shares(years.map((y) => y.hours));
    const covers = this.yearCovers();
    return years.map((y, i) => ({
      key: y.year,
      name: String(y.year),
      share: ratios[i],
      cells: {
        hours: format.hours(y.hours),
        rating: y.averageRating !== null ? format.rating(y.averageRating) : null,
        games: String(y.gameCount),
      },
      link: GAMES_LINK,
      queryParams: gamesLinkParams({ released: y.year, sort: 'hours' }),
      cover: covers.get(y.year) ?? null,
    }));
  });
}
