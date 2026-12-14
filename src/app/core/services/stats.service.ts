import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api-base-url';
import {
  ActivityStats,
  CompletionStats,
  DeveloperStats,
  GameRankings,
  GenreStat,
  InProgressExperience,
  MostPlayedGame,
  PlatformStats,
  PlayFacts,
  RatingStats,
  ReleaseEraStats,
  RunListOrder,
  RunListPage,
  SagaStat,
  StatsSummary,
  TopRatedExperience,
  TopRatedGame,
  YearNote,
  YearNoteRequest,
  YearStat,
  YearSummary,
} from '../models/stats.model';
import { CachedResource, UserDataCache } from './user-data-cache';

type YearKey = number | 'all';

/**
 * Developer ranking request shared by the stats hub teaser and the studios section, so both read
 * the same cached entry. 0 asks for every developer (the studios section lists them all).
 */
export const DEVELOPER_RANKING_LIMIT = 0;
export const DEVELOPER_MIN_RATED_GAMES = 2;
/** Rows of every full ranking of the stats Games screen (the API caps stats lists at 50). */
export const STATS_RANKING_LIMIT = 50;

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/stats`;
  private readonly cache = inject(UserDataCache);
  private readonly summary = this.cache.resource(() =>
    this.http.get<StatsSummary>(`${this.baseUrl}/summary`),
  );
  private readonly byYear = this.cache.resource(() =>
    this.http.get<YearStat[]>(`${this.baseUrl}/by-year`),
  );
  private readonly yearSummaries = new Map<number, CachedResource<YearSummary>>();
  private readonly years = this.cache.resource(() => this.http.get<number[]>(`${this.baseUrl}/years`));
  private readonly inProgress = this.cache.resource(() =>
    this.http.get<InProgressExperience[]>(`${this.baseUrl}/in-progress`),
  );
  private readonly bySaga = new Map<YearKey, CachedResource<SagaStat[]>>();
  /** One cached resource per limit (callers use a few fixed limits: the dashboard, the run rank). */
  private readonly topRated = new Map<number, CachedResource<TopRatedExperience[]>>();
  private readonly topRatedGames = new Map<number, CachedResource<TopRatedGame[]>>();
  private readonly mostPlayedSingleplayer = new Map<number, CachedResource<MostPlayedGame[]>>();
  private readonly mostPlayedOnline = new Map<number, CachedResource<MostPlayedGame[]>>();
  /** Per-year resources of the stats hub sections; the key `all` is the request without a year. */
  private readonly activity = new Map<YearKey, CachedResource<ActivityStats>>();
  private readonly recentActivity = this.cache.resource(() =>
    this.http.get<ActivityStats>(`${this.baseUrl}/activity`, { params: { range: 'last12' } }),
  );
  private readonly byPlatform = new Map<YearKey, CachedResource<PlatformStats>>();
  private readonly completion = new Map<YearKey, CachedResource<CompletionStats>>();
  private readonly ratings = new Map<YearKey, CachedResource<RatingStats>>();
  private readonly byDeveloper = new Map<string, CachedResource<DeveloperStats>>();
  private readonly byPublisher = new Map<string, CachedResource<DeveloperStats>>();
  private readonly byReleaseEra = new Map<YearKey, CachedResource<ReleaseEraStats>>();
  private readonly byGenre = new Map<YearKey, CachedResource<GenreStat[]>>();
  private readonly playFacts = this.cache.resource(() => this.http.get<PlayFacts>(`${this.baseUrl}/play-facts`));
  private readonly gameRankings = new Map<YearKey, CachedResource<GameRankings>>();

  /** Cached (see `UserDataCache`): may emit the cached summary, then a fresher one. */
  getSummary(): Observable<StatsSummary> {
    return this.summary.get();
  }

  /** Cached (see `UserDataCache`): may emit the cached list, then a fresher one. */
  getByYear(): Observable<YearStat[]> {
    return this.byYear.get();
  }

  /** Years with data, most recent first. Cached (see `UserDataCache`). */
  getYears(): Observable<number[]> {
    return this.years.get();
  }

  /**
   * A page of every run of the user (page from 0, up to 50 per page). Never cached: the list asks its
   * first page when it opens and the next ones on demand, so it always reads the current runs.
   */
  getRuns(page: number, size: number, order: RunListOrder): Observable<RunListPage> {
    return this.http.get<RunListPage>(`${this.baseUrl}/runs`, {
      params: { page, size, order },
    });
  }

  /** A year's summary. Cached per year (see `UserDataCache`): the summary and the habits tab share it. */
  getYearSummary(year: number): Observable<YearSummary> {
    let resource = this.yearSummaries.get(year);
    if (!resource) {
      resource = this.cache.resource(() => this.http.get<YearSummary>(`${this.baseUrl}/years/${year}`));
      this.yearSummaries.set(year, resource);
    }
    return resource.get();
  }

  saveYearNote(year: number, request: YearNoteRequest): Observable<YearNote> {
    return this.http
      .put<YearNote>(`${this.baseUrl}/years/${year}/note`, request)
      .pipe(this.cache.invalidateOnWrite());
  }

  /**
   * Picks the year's GOTY among the games tied on its best average (null: the automatic pick again);
   * answers the year's summary with it.
   */
  chooseGoty(year: number, gameId: number | null): Observable<YearSummary> {
    return this.http
      .put<YearSummary>(`${this.baseUrl}/years/${year}/goty`, { gameId })
      .pipe(this.cache.invalidateOnWrite());
  }

  /** EN_CURSO runs across all games, most recently started first. Cached (see `UserDataCache`). */
  getInProgress(): Observable<InProgressExperience[]> {
    return this.inProgress.get();
  }

  /** Hours and games per saga of a year (the games played in it; null: all time). Cached per year. */
  getBySaga(year: number | null = null): Observable<SagaStat[]> {
    return this.perYear(this.bySaga, year, 'by-saga').get();
  }

  /**
   * Hours and games per genre of a year (the games played in it; null: all time). Cached per year: the hub
   * and the genres section share it.
   */
  getByGenre(year: number | null = null): Observable<GenreStat[]> {
    return this.perYear(this.byGenre, year, 'by-genre').get();
  }

  /** Rated runs (and online ratings), one entry each: the run rank of a run's page. Cached per limit. */
  getTopRated(limit = 5): Observable<TopRatedExperience[]> {
    return this.perLimit(this.topRated, limit, 'top-rated').get();
  }

  /** Best rated games, one per game (all its rated runs and its online rating averaged). Cached per limit. */
  getTopRatedGames(limit = 5): Observable<TopRatedGame[]> {
    return this.perLimit(this.topRatedGames, limit, 'top-rated-games').get();
  }

  /** Cached per limit (see `UserDataCache`). */
  getMostPlayedSingleplayer(limit = 5): Observable<MostPlayedGame[]> {
    return this.perLimit(this.mostPlayedSingleplayer, limit, 'most-played/singleplayer').get();
  }

  /** Cached per limit (see `UserDataCache`). */
  getMostPlayedOnline(limit = 5): Observable<MostPlayedGame[]> {
    return this.perLimit(this.mostPlayedOnline, limit, 'most-played/online').get();
  }

  /**
   * Diary activity of a year (null: the current year, as the API defaults). Streaks are all-time
   * whatever the year. Cached per year (see `UserDataCache`).
   */
  getActivity(year: number | null = null): Observable<ActivityStats> {
    return this.perYear(this.activity, year, 'activity').get();
  }

  /** Diary activity of the last 12 months (up to today) plus all-time streaks. Cached. */
  getRecentActivity(): Observable<ActivityStats> {
    return this.recentActivity.get();
  }

  /** Hours, runs and ratings per platform of a year (null: all time). Cached per year. */
  getByPlatform(year: number | null = null): Observable<PlatformStats> {
    return this.perYear(this.byPlatform, year, 'by-platform').get();
  }

  /** Top developers by hours and by rating of a year (null: all time). Cached per parameters. */
  getByDeveloper(
    year: number | null = null,
    limit = DEVELOPER_RANKING_LIMIT,
    minRatedGames = DEVELOPER_MIN_RATED_GAMES,
  ): Observable<DeveloperStats> {
    return this.studioRanking(this.byDeveloper, 'by-developer', year, limit, minRatedGames);
  }

  /** Top publishers by hours and by rating of a year (null: all time); each stat's `developer` holds the publisher. */
  getByPublisher(
    year: number | null = null,
    limit = DEVELOPER_RANKING_LIMIT,
    minRatedGames = DEVELOPER_MIN_RATED_GAMES,
  ): Observable<DeveloperStats> {
    return this.studioRanking(this.byPublisher, 'by-publisher', year, limit, minRatedGames);
  }

  /** A studio ranking (`path`) cached per parameters. */
  private studioRanking(
    resources: Map<string, CachedResource<DeveloperStats>>,
    path: string,
    year: number | null,
    limit: number,
    minRatedGames: number,
  ): Observable<DeveloperStats> {
    const key = `${year ?? 'all'}:${limit}:${minRatedGames}`;
    let resource = resources.get(key);
    if (!resource) {
      const params: Record<string, number> = { limit, minRatedGames };
      if (year !== null) params['year'] = year;
      resource = this.cache.resource(() => this.http.get<DeveloperStats>(`${this.baseUrl}/${path}`, { params }));
      resources.set(key, resource);
    }
    return resource.get();
  }

  /** Games per release decade and year (the games played in a year; null: all time). Cached per year. */
  getByReleaseEra(year: number | null = null): Observable<ReleaseEraStats> {
    return this.perYear(this.byReleaseEra, year, 'by-release-era').get();
  }

  /** Completion habits of a year (null: all time). Cached per year. */
  getCompletion(year: number | null = null): Observable<CompletionStats> {
    return this.perYear(this.completion, year, 'completion').get();
  }

  /** Rating distribution of a year (null: all time). Cached per year. */
  getRatings(year: number | null = null): Observable<RatingStats> {
    return this.perYear(this.ratings, year, 'ratings').get();
  }

  /**
   * Replays, longest runs, short gems, diary days and pending games of a year (null: all time; the pending
   * games do not depend on it). Cached per year: the hub and the Games section share it.
   */
  getGameRankings(year: number | null = null): Observable<GameRankings> {
    return this.perYear(this.gameRankings, year, 'game-rankings', { limit: STATS_RANKING_LIMIT }).get();
  }

  /** Every run's year, platform, hours and days to finish, for the library's run filters. Cached. */
  getPlayFacts(): Observable<PlayFacts> {
    return this.playFacts.get();
  }

  /** The cached resource of `path?year=<year>` (no year param for null) plus `params`, created on first use. */
  private perYear<T>(
    resources: Map<YearKey, CachedResource<T>>,
    year: number | null,
    path: string,
    params: Record<string, number> = {},
  ): CachedResource<T> {
    const key: YearKey = year ?? 'all';
    let resource = resources.get(key);
    if (!resource) {
      const all = year === null ? params : { ...params, year };
      const options = Object.keys(all).length ? { params: all } : {};
      resource = this.cache.resource(() => this.http.get<T>(`${this.baseUrl}/${path}`, options));
      resources.set(key, resource);
    }
    return resource;
  }

  /** The cached resource of `path?limit=<limit>`, created on first use. */
  private perLimit<T>(resources: Map<number, CachedResource<T>>, limit: number, path: string): CachedResource<T> {
    let resource = resources.get(limit);
    if (!resource) {
      resource = this.cache.resource(() => this.http.get<T>(`${this.baseUrl}/${path}`, { params: { limit } }));
      resources.set(limit, resource);
    }
    return resource;
  }
}
