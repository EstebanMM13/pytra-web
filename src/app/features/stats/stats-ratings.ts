import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { formatGenreName } from '../../shared/pipes/genre-name.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ICONS } from '../../shared/ui/icons';
import { Skeleton } from '../../shared/ui/skeleton';
import { ratingTone } from '../../shared/utils/rating-tone';
import { StatsBar, StatsBarList } from './stats-bar-list';
import { StatsFigure } from './stats-figure';
import { statsFormat } from './stats-format';
import { StatsLoadError } from './stats-load-error';
import { periodParams } from './stats-period';
import { STATS_CARD, STATS_CARD_TITLE } from './stats-section-head';
import { statsSection } from './stats-section';
import {
  GAMES_LINK,
  MIN_GENRE_RATINGS,
  RatingSpread,
  RatingTemperament,
  columnHeights,
  gamesLinkParams,
  histogramColumns,
  ratingShare,
  ratingSpread,
  ratingTemperament,
  splitBySample,
} from './stats.logic';

/** Rows of the short rankings per genre and platform (the full ones are in the rankings tab). */
const SHORT_RANKING = 5;

/** Plain-language hints of the mean and spread cards (listed in full so the keys stay greppable). */
const TEMPERAMENT_KEYS: Record<RatingTemperament, string> = {
  generous: 'stats.ratings.temperament.generous',
  balanced: 'stats.ratings.temperament.balanced',
  strict: 'stats.ratings.temperament.strict',
};
const SPREAD_KEYS: Record<RatingSpread, string> = {
  tight: 'stats.ratings.spread.tight',
  moderate: 'stats.ratings.spread.moderate',
  wide: 'stats.ratings.spread.wide',
};

/**
 * Ratings block (the style tab, a year's detail for `year`): one card with the histogram of the
 * 21 half-point buckets (gold columns over a baseline, only whole points labelled) and beside it the
 * mean (with a plain-language read), median, spread (with its read) and count; then short rankings of
 * the average per genre and per platform (rows open the library filtered by them, "see all" the
 * rankings tab in the same period).
 */
@Component({
  selector: 'app-stats-ratings',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    TranslatePipe,
    TranslatePluralPipe,
    Skeleton,
    StatsBarList,
    StatsFigure,
    StatsLoadError,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-ratings.html',
  host: { class: 'flex flex-col gap-4 md:gap-6' },
})
export class StatsRatings {
  protected readonly icons = ICONS;
  protected readonly card = STATS_CARD;
  protected readonly cardTitle = STATS_CARD_TITLE;
  protected readonly minGenreRatings = MIN_GENRE_RATINGS;
  private readonly stats = inject(StatsService);
  protected readonly format = statsFormat();
  /** The year on screen; null for all time. */
  readonly year = input<number | null>(null);
  protected readonly section = statsSection((year) => this.stats.getRatings(year), this.year);
  protected readonly state = this.section.state;
  /** Query params of the "see all" links: the rankings in the same period. */
  protected readonly rankingParams = computed(() => periodParams(this.state().year));

  /** Translation key of the mean's plain-language read, null without ratings. */
  protected readonly temperamentKey = computed(() => {
    const temperament = ratingTemperament(this.state().data?.mean);
    return temperament ? TEMPERAMENT_KEYS[temperament] : null;
  });
  /** Translation key of the spread's plain-language read, null without ratings. */
  protected readonly spreadKey = computed(() => {
    const spread = ratingSpread(this.state().data?.standardDeviation);
    return spread ? SPREAD_KEYS[spread] : null;
  });

  /** The figures beside the histogram, formatted on the user's rating scale. */
  protected readonly summary = computed(() => {
    const r = this.state().data;
    const f = this.format;
    return {
      mean: f.rating(r?.mean),
      median: f.rating(r?.median),
      deviation: f.rating(r?.standardDeviation),
    };
  });

  /**
   * The 21 half-point columns (the last one is a perfect 10), labelled only on whole points so the
   * labels fit any width, and the chart's description for screen readers.
   */
  protected readonly histogram = computed(() => {
    const r = this.state().data;
    const columns = histogramColumns(r?.histogram ?? [], false);
    const heights = columnHeights(columns.map((c) => c.count));
    const f = this.format;
    const top = columns.reduce<(typeof columns)[number] | null>((best, c) => (c.count > (best?.count ?? 0) ? c : best), null);
    const range = (c: (typeof columns)[number]) => (c.from === c.to ? f.point(c.from) : `${f.point(c.from)}–${f.point(c.to)}`);
    return {
      aria: f.plural('stats.ratings.histogramAria', r?.ratedCount ?? 0, { range: top ? range(top) : '—' }),
      columns: columns.map((c, i) => {
        const from = f.point(c.from);
        return {
          key: c.from,
          height: heights[i],
          label: Number.isInteger(c.from) ? from : '',
          title:
            c.from === c.to
              ? f.text('stats.ratings.histogramPoint', { point: from, count: c.count })
              : f.text('stats.ratings.histogramBar', { from, to: f.point(c.to), count: c.count }),
        };
      }),
    };
  });

  protected readonly genres = computed(() => {
    const byGenre = [...(this.state().data?.byGenre ?? [])].sort((a, b) => b.averageRating - a.averageRating);
    return splitBySample(byGenre, (g) => g.ratedCount, MIN_GENRE_RATINGS);
  });

  protected readonly genreRows = computed<StatsBar[]>(() => {
    const year = this.state().year;
    return this.genres()
      .shown.slice(0, SHORT_RANKING)
      .map((g) => ({
        key: g.genreId,
        label: formatGenreName(g.genreName),
        share: ratingShare(g.averageRating),
        figure: this.format.rating(g.averageRating),
        figureClass: ratingTone(g.averageRating),
        sub: this.format.plural('stats.ratings.count', g.ratedCount),
        link: GAMES_LINK,
        queryParams: gamesLinkParams({ genre: g.genreId, year, sort: 'rating' }),
      }));
  });

  protected readonly platformRows = computed<StatsBar[]>(() => {
    const year = this.state().year;
    return [...(this.state().data?.byPlatform ?? [])]
      .sort((a, b) => b.averageRating - a.averageRating)
      .slice(0, SHORT_RANKING)
      .map((p) => ({
        key: p.platformId,
        label: this.format.platform(p.name),
        share: ratingShare(p.averageRating),
        figure: this.format.rating(p.averageRating),
        figureClass: ratingTone(p.averageRating),
        sub: this.format.plural('stats.ratings.count', p.ratedCount),
        link: GAMES_LINK,
        queryParams: gamesLinkParams({ platform: p.platformId, year, sort: 'rating' }),
      }));
  });
}
