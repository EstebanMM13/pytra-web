import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, combineLatest, map, of } from 'rxjs';
import { CompletionStats, RatingStats, YearStat } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { Skeleton } from '../../shared/ui/skeleton';
import { STATS_LIST_PREVIEW } from './stats-bar-list';
import { statsFormat } from './stats-format';
import { genreProfiles, genreShareBase, genresOfTheYear } from './stats-genres.logic';
import { statsLibrary, statsPlayFacts } from './stats-library';
import { StatsListRow } from './stats-list-row';
import { StatsLoadError } from './stats-load-error';
import { StatsPageHeader } from './stats-page-header';
import { RankingSort, sortOptions } from './stats-ranking';
import { StatsRankingNav } from './stats-ranking-nav';
import { RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';
import { STATS_CARD, StatsSectionHead } from './stats-section-head';
import { StatsTabs } from './stats-tabs';
import { statsSection } from './stats-section';
import { GAMES_LINK, MIN_GENRE_RATINGS, gamesLinkParams, genreCovers, joinParts, percentFormat, ratingShare, shares } from './stats.logic';

/** Years listed in "genre of each year". */
export const GENRE_YEARS = 8;

/** The orders the genres ranking offers. */
const GENRE_SORTS = ['hours', 'rating', 'games'] as const satisfies readonly RankingSort[];
type GenreSort = (typeof GENRE_SORTS)[number];

/** One row of "genre of each year". */
interface GenreYear {
  key: number;
  label: string;
  share: number;
  figure: string;
  queryParams: Record<string, string>;
}

/**
 * Genres section (`/stats/genres`, all time): every genre in a table by hours, by rating (only
 * those with enough ratings) or by games, each with its share of all the hours and its abandonment
 * on the second line, and each year's main genre (run hours from `/stats/play-facts` credited to
 * the genres of the library's games). Only the genre list is required: ratings, abandonment, the
 * yearly hours, the play facts and the library each fall back to nothing when they fail. Genres
 * open the library filtered by them.
 */
@Component({
  selector: 'app-stats-genres',
  imports: [
    Navbar,
    TranslatePipe,
    TranslatePluralPipe,
    Skeleton,
    StatsListRow,
    StatsLoadError,
    StatsPageHeader,
    StatsRankingNav,
    StatsRankingTable,
    StatsSectionHead,
    StatsTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-genres.html',
})
export class StatsGenres {
  protected readonly card = STATS_CARD;
  protected readonly preview = STATS_LIST_PREVIEW;
  protected readonly gamesLink = GAMES_LINK;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  private readonly library = statsLibrary();
  private readonly playFacts = statsPlayFacts();

  // All-time data: the year param is ignored. Only the genre list is essential.
  protected readonly section = statsSection(() =>
    combineLatest([
      this.stats.getByGenre(),
      this.stats.getRatings().pipe(catchError(() => of<Pick<RatingStats, 'byGenre'>>({ byGenre: [] }))),
      this.stats.getCompletion().pipe(catchError(() => of<Pick<CompletionStats, 'abandonmentByGenre'>>({ abandonmentByGenre: [] }))),
      this.stats.getByYear().pipe(catchError(() => of<YearStat[]>([]))),
    ]).pipe(map(([byGenre, ratings, completion, years]) => ({ byGenre, ratings, completion, years }))),
  );
  protected readonly state = this.section.state;
  /** The most played game's cover per genre, one pass per library list. */
  private readonly covers = computed(() => genreCovers(this.library() ?? [], 1));

  protected readonly profiles = computed(() => {
    const data = this.state().data;
    if (!data) return [];
    return genreProfiles(
      data.byGenre,
      data.ratings.byGenre,
      data.completion.abandonmentByGenre,
      genreShareBase(this.library(), data.years),
      formatGenreName,
    );
  });

  protected readonly sortOptions = sortOptions(GENRE_SORTS);
  protected readonly ranking = signal<GenreSort>('hours');
  protected readonly columns = rankingColumns(['hours', 'rating', 'games']);
  protected readonly minRatings = MIN_GENRE_RATINGS;

  /** Rated genres left out of the rating order for having too few ratings. */
  protected readonly hiddenByRating = computed(() =>
    this.ranking() === 'rating' ? this.profiles().filter((p) => p.rating === null && p.ratedCount > 0).length : 0,
  );

  /** Every genre by hours or by games, or the ones with enough ratings by rating; opens the library on it. */
  protected readonly rows = computed<RankingRow[]>(() => {
    const format = this.format;
    const percent = percentFormat(format.locale());
    const sort = this.ranking();
    const profiles =
      sort === 'rating'
        ? this.profiles()
            .filter((p) => p.rating !== null)
            .sort((a, b) => b.rating! - a.rating! || b.hours - a.hours)
        : sort === 'games'
          ? this.profiles()
              .filter((p) => p.gameCount > 0)
              .sort((a, b) => b.gameCount - a.gameCount || b.hours - a.hours)
          : this.profiles();
    const ratios = shares(profiles.map((p) => (sort === 'games' ? p.gameCount : p.hours)));
    return profiles.map((p, i) => ({
      key: p.genreId,
      name: p.name,
      detail:
        joinParts([
          p.hours > 0 ? format.text('stats.rankings.shareOfHours', { percent: percent(p.share) }) : null,
          p.abandonment !== null ? format.text('stats.genres.abandonedShare', { percent: percent(p.abandonment) }) : null,
        ]) || null,
      share: sort === 'rating' ? ratingShare(p.rating) : ratios[i],
      cells: {
        hours: format.hours(p.hours),
        rating: p.rating !== null ? format.rating(p.rating) : null,
        games: String(p.gameCount),
      },
      link: GAMES_LINK,
      queryParams: gamesLinkParams({ genre: p.genreId, sort: sort === 'rating' ? 'rating' : 'hours' }),
      cover: this.covers().get(p.genreId)?.[0] ?? null,
    }));
  });

  /** Each year's main genre, newest first, with its share of the year (needs the play facts and the library). */
  protected readonly years = computed<GenreYear[]>(() => {
    const facts = this.playFacts();
    const games = this.library();
    if (!facts || !games?.length) return [];
    const percent = percentFormat(this.format.locale());
    return genresOfTheYear(facts.runs, games, formatGenreName)
      .slice(0, GENRE_YEARS)
      .map((y) => ({
        key: y.year,
        label: `${y.year} · ${y.name}`,
        share: y.share,
        figure: percent(y.share),
        queryParams: gamesLinkParams({ genre: y.genreId, year: y.year, sort: 'hours' }),
      }));
  });
}
