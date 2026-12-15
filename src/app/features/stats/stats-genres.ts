import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, combineLatest, map, of } from 'rxjs';
import { CompletionStats, RatingStats, YearStat } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ICONS } from '../../shared/ui/icons';
import { SectionHeader } from '../../shared/ui/section-header';
import { Segmented } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { STATS_LIST_PREVIEW, StatsBar, StatsBarList } from './stats-bar-list';
import { StatsCallout } from './stats-callout';
import { MAX_STACK_COVERS } from './stats-cover-stack';
import { statsFormat } from './stats-format';
import { GenreProfile, genreHighlights, genreProfiles, genreShareBase, genresOfTheYear } from './stats-genres.logic';
import { STATS_HERO_RADIUS } from './stats-hero';
import { statsLibrary, statsPeriodGames, statsPlayFacts } from './stats-library';
import { StatsLoadError } from './stats-load-error';
import { RANKING_OPTIONS, RankingMode } from './stats-ranking';
import { statsSection } from './stats-section';
import { StatsSpotlight } from './stats-spotlight';
import { CoverRef, GAMES_LINK, MIN_GENRE_RATINGS, gamesLinkParams, genreCovers, joinParts, percentFormat, ratingShare, shares, withArt } from './stats.logic';

/** Years listed in "genre of each year". */
export const GENRE_YEARS = 8;

/** A callout of the genres page: a genre standing out for one reason. */
interface GenreCallout {
  key: 'bestRated' | 'mostGames';
  label: string;
  genre: GenreProfile;
  figure: string;
  figureClass: string;
  covers: CoverRef[];
  queryParams: Record<string, string>;
}

/**
 * Genres section (`/stats/collection/genres`): the most played one as the spotlight (its share
 * of all the hours, games and rating), the genres
 * that stand out (best rated, most games), every genre ranked by hours or by rating (only those with
 * enough ratings), and each year's main genre (run hours from `/stats/play-facts` credited
 * to the genres of the library's games). Only the genre list is required: ratings, abandonment,
 * the yearly hours, the play facts and the library each fall back to nothing when they fail.
 * Genres open the library filtered by them.
 */
@Component({
  selector: 'app-stats-genres',
  imports: [
    TranslatePipe,
    TranslatePluralPipe,
    SectionHeader,
    Segmented,
    Skeleton,
    StatsBarList,
    StatsCallout,
    StatsLoadError,
    StatsSpotlight,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4 md:gap-6' },
  templateUrl: './stats-genres.html',
})
export class StatsGenres {
  /** The period on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly preview = STATS_LIST_PREVIEW;
  protected readonly heroRadius = STATS_HERO_RADIUS;
  protected readonly gamesLink = GAMES_LINK;
  protected readonly icon = ICONS.genres;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  private readonly library = statsLibrary();
  private readonly playFacts = statsPlayFacts();

  // Only the genre list is essential.
  protected readonly section = statsSection(
    (year) =>
      combineLatest([
        this.stats.getByGenre(year),
        this.stats.getRatings(year).pipe(catchError(() => of<Pick<RatingStats, 'byGenre'>>({ byGenre: [] }))),
        this.stats
          .getCompletion(year)
          .pipe(catchError(() => of<Pick<CompletionStats, 'abandonmentByGenre'>>({ abandonmentByGenre: [] }))),
        this.stats.getByYear().pipe(catchError(() => of<YearStat[]>([]))),
      ]).pipe(map(([byGenre, ratings, completion, years]) => ({ byGenre, ratings, completion, years }))),
    this.year,
  );
  protected readonly state = this.section.state;
  private readonly periodGames = statsPeriodGames(this.library, this.year);
  protected readonly coversPending = computed(() => this.periodGames() === null);
  /** Covers per genre (of the period's games), one pass per list. */
  private readonly covers = computed(() => genreCovers(this.periodGames() ?? [], MAX_STACK_COVERS));

  protected readonly profiles = computed(() => {
    const data = this.state().data;
    if (!data) return [];
    return genreProfiles(
      data.byGenre,
      data.ratings.byGenre,
      data.completion.abandonmentByGenre,
      genreShareBase(this.library(), data.years, this.year()),
      formatGenreName,
    );
  });

  private coversOf(genreId: number): CoverRef[] {
    return this.covers().get(genreId) ?? [];
  }

  /** The most played genre, with its covers; null without hours. */
  protected readonly top = computed(() => {
    const top = this.profiles()[0];
    if (!top || top.hours <= 0) return null;
    const format = this.format;
    return {
      ...top,
      covers: withArt(this.coversOf(top.genreId)),
      percent: percentFormat(format.locale())(top.share),
      shareHint: format.text('stats.genres.shareOfHours', { hours: format.hours(top.hours) }),
      meta: joinParts([
        format.plural('common.games', top.gameCount),
        top.rating !== null ? format.text('stats.platforms.average', { rating: format.rating(top.rating) }) : null,
      ]),
      queryParams: gamesLinkParams({ genre: top.genreId, year: this.year(), sort: 'hours' }),
    };
  });

  protected readonly callouts = computed<GenreCallout[]>(() => {
    const highlights = genreHighlights(this.profiles());
    const format = this.format;
    const callouts: (Omit<GenreCallout, 'covers' | 'queryParams'> | null)[] = [
      highlights.bestRated && {
        key: 'bestRated',
        label: 'stats.genres.bestRated',
        genre: highlights.bestRated,
        figure: format.rating(highlights.bestRated.rating),
        figureClass: ratingTone(highlights.bestRated.rating),
      },
      highlights.mostGames && {
        key: 'mostGames',
        label: 'stats.genres.mostGames',
        genre: highlights.mostGames,
        figure: String(highlights.mostGames.gameCount),
        figureClass: '',
      },
    ];
    return callouts
      .filter((c): c is Omit<GenreCallout, 'covers' | 'queryParams'> => c !== null)
      .map((c) => ({
        ...c,
        covers: this.coversOf(c.genre.genreId).slice(0, 1),
        queryParams: gamesLinkParams({ genre: c.genre.genreId, year: this.year(), sort: c.key === 'bestRated' ? 'rating' : undefined }),
      }));
  });

  protected readonly rankingOptions = RANKING_OPTIONS;
  protected readonly ranking = signal<RankingMode>('hours');
  protected readonly minRatings = MIN_GENRE_RATINGS;

  /** Rated genres left out of the rating order for having too few ratings. */
  protected readonly hiddenByRating = computed(() =>
    this.ranking() === 'rating' ? this.profiles().filter((p) => p.rating === null && p.ratedCount > 0).length : 0,
  );

  /** Every genre by hours, or the ones with enough ratings by rating; opens the library on it. */
  protected readonly rows = computed<StatsBar[]>(() => {
    const format = this.format;
    const percent = percentFormat(format.locale());
    const byRating = this.ranking() === 'rating';
    const profiles = byRating
      ? this.profiles()
          .filter((p) => p.rating !== null)
          .sort((a, b) => b.rating! - a.rating! || b.hours - a.hours)
      : this.profiles();
    const ratios = shares(profiles.map((p) => p.hours));
    return profiles.map((p, i) => ({
      key: p.genreId,
      label: p.name,
      share: byRating ? ratingShare(p.rating) : ratios[i],
      figure: byRating ? format.rating(p.rating) : format.hours(p.hours),
      figureClass: byRating ? ratingTone(p.rating) : undefined,
      sub: byRating
        ? joinParts([format.plural('stats.ratings.count', p.ratedCount), format.hours(p.hours)])
        : joinParts([
            format.plural('common.games', p.gameCount),
            p.rating !== null ? format.text('stats.platforms.average', { rating: format.rating(p.rating) }) : null,
            p.abandonment !== null ? format.text('stats.genres.abandonedShare', { percent: percent(p.abandonment) }) : null,
          ]),
      link: GAMES_LINK,
      queryParams: gamesLinkParams({ genre: p.genreId, year: this.year(), sort: this.ranking() }),
      cover: this.coversOf(p.genreId)[0] ?? null,
    }));
  });

  /**
   * Each year's main genre, newest first, as bars of its share of the year (needs the play facts and
   * the library); not with a year picked (a list of years).
   */
  protected readonly years = computed<StatsBar[]>(() => {
    if (this.year() !== null) return [];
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
        link: GAMES_LINK,
        queryParams: gamesLinkParams({ genre: y.genreId, year: y.year, sort: 'hours' }),
      }));
  });
}
