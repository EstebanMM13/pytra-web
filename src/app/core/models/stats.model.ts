import { ExperienceStatus } from './experience.model';
import { LegacyPlatformCode } from './platform.model';

export interface StatsSummary {
  totalGames: number;
  totalSagas: number;
  totalExperiences: number;
  totalSingleplayerHours: number;
  totalOnlineHours: number;
  totalPlatinums: number;
  totalFullCompletions: number;
  /** Mean of the run ratings and online ratings (null when nothing is rated). */
  averageRating: number | null;
  replayCount: number;
  completedCount: number;
  abandonedCount: number;
  /** PROBADO runs. Optional: absent from an API deployed before the status existed. */
  triedCount?: number;
  inProgressCount: number;
}

export interface YearStat {
  year: number;
  totalHours: number;
  experienceCount: number;
  /** Mean rating of the year's rated runs (null when nothing is rated). */
  averageRating: number | null;
  /** Diary hours of the year counted into online playtime, included in `totalHours` (absent from older APIs). */
  onlineHours?: number;
}

export interface SagaStat {
  sagaId: number | null;
  sagaName: string;
  gameCount: number;
  totalHours: number;
}

export interface GenreStat {
  genreId: number;
  genreName: string;
  gameCount: number;
  totalHours: number;
}

/** A rated run, or a game's online playtime (`online: true`, no run label nor experience id). */
export interface TopRatedExperience {
  gameId: number;
  gameName: string;
  runLabel: string | null;
  rating: number;
  /** The run's id; null for online entries (absent from older API versions). */
  experienceId?: number | null;
  online?: boolean;
}

/**
 * A game of the all-time best rated ranking, once per game: the mean of every rated run and the
 * online rating (`ratedCount` ratings averaged), with all its hours (runs and online).
 */
export interface TopRatedGame {
  gameId: number;
  gameName: string;
  rating: number;
  ratedCount: number;
  hours: number;
}

export interface MostPlayedGame {
  gameId: number;
  gameName: string;
  totalHours: number;
}

/** Game rankings of the stats Games screen (`/stats/game-rankings`): CONFIRMED games, up to 50 rows each. */
export interface GameRankings {
  /** Games with 2+ runs that are not pending, most runs first. */
  mostReplayed: { gameId: number; gameName: string; runCount: number; hours: number }[];
  /** Single runs by their own hours, longest first. */
  longestRuns: { experienceId: number; gameId: number; gameName: string; runLabel: string | null; hours: number }[];
  /** Games rated 8+ with at most 15 total hours, best rating first. */
  shortGems: { gameId: number; gameName: string; rating: number; hours: number }[];
  /** Games by distinct diary days, most first. */
  mostDaysPlayed: { gameId: number; gameName: string; days: number }[];
  /**
   * Pending games as the library's Pendiente tab sees them (in the backlog, or a single player game
   * without runs), oldest waiting first; `pendingSince` (local ISO date-time) is when the game was added.
   * `experienceId` and `runLabel` are always null since "Pendiente" moved from runs to the game.
   */
  longestPending: {
    gameId: number;
    gameName: string;
    experienceId: number | null;
    runLabel: string | null;
    pendingSince: string;
  }[];
}

/** A run with status EN_CURSO, from `/stats/in-progress` (most recently started first). */
export interface InProgressExperience {
  experienceId: number;
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
  runLabel: string;
  /** Legacy enum code (old clients); use platformName/platformColor. */
  platform: LegacyPlatformCode;
  platformId: number;
  platformName: string;
  platformColor: string | null;
  startDate: string | null;
  hours: number | null;
  updatedAt: string;
  /** A completed run whose postgame is still being played (absent or false: the run is in progress). */
  postgame?: boolean;
}

/** One month of a year summary (`month` is 1-12). */
export interface MonthHours {
  month: number;
  hours: number;
}

/** A run of the all-time runs list (`/stats/runs`): only what its row shows. */
export interface RunListItem {
  experienceId: number;
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
  runLabel: string;
  status: ExperienceStatus;
  hours: number;
  rating: number | null;
  platinum: boolean;
  fullCompletion: boolean;
  postgame: boolean;
  startDate: string | null;
  endDate: string | null;
  /** The run's own year field; null when it only has dates. */
  year: number | null;
}

/** A page of the all-time runs list; `total` counts every run of the user. */
export interface RunListPage {
  items: RunListItem[];
  total: number;
  page: number;
  size: number;
}

/** Order of the all-time runs list: by start (end when undated), the undated always last. */
export type RunListOrder = 'newest' | 'oldest';

/** A run counted in a year summary, ordered by rating desc (unrated last), then hours desc. */
export interface YearExperience {
  experienceId: number;
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
  runLabel: string;
  status: ExperienceStatus;
  hours: number | null;
  rating: number | null;
  platinum: boolean;
  fullCompletion: boolean;
  /** Legacy enum code (old clients); use platformName/platformColor. */
  platform: LegacyPlatformCode;
  platformId: number;
  platformName: string;
  platformColor: string | null;
  month: number | null;
  startDate: string | null;
  endDate: string | null;
  /** What the run was in the year. Optional: absent from an API deployed before it existed. */
  yearRole?: YearRunRole;
  /** The run's hours in this year; `hours` is the run's total. Optional like `yearRole`. */
  yearHours?: number;
  /** The run replays a game already played. Optional like `yearRole`. */
  replay?: boolean;
}

/** Credits, abandonment or end of a trial in the year, its postgame, or played before the credits / still in progress. */
export type YearRunRole = 'COMPLETED' | 'ABANDONED' | 'TRIED' | 'POSTGAME' | 'PLAYING';

/** A game ranked by its average rating over the year's completed runs. */
export interface RatedGame {
  gameId: number;
  gameName: string;
  avgRating: number;
  experienceCount: number;
  totalHours: number;
  /** The game's cover (absent from older API versions). */
  coverImageUrl?: string | null;
}

export interface RatedGameBrief {
  gameId: number;
  gameName: string;
  avgRating: number;
}

export interface YearSagaStat {
  sagaId: number;
  sagaName: string;
  experienceCount: number;
  gameCount: number;
  totalHours: number;
}

export interface YearGenreStat {
  genreId: number;
  genreName: string;
  experienceCount: number;
  gameCount: number;
  totalHours: number;
}

/** Free-text yearly review; both texts are null until the user writes one. */
export interface YearNote {
  summary: string | null;
  highlights: string | null;
  updatedAt: string | null;
}

export interface YearNoteRequest {
  summary: string | null;
  highlights: string | null;
}

/** An online game played in the year: its diary hours of that year counted into its online playtime. */
export interface YearOnlineGame {
  gameId: number;
  gameName: string;
  coverImageUrl: string | null;
  hours: number;
  /** Diary days of the year with hours counted for the game. */
  dayCount: number;
}

/** `GET /stats/years/{year}`: the year in review. */
export interface YearSummary {
  year: number;
  totalHours: number;
  experienceCount: number;
  completedCount: number;
  abandonedCount: number;
  /** PROBADO runs ending in the year. Optional: absent from an older API. */
  triedCount?: number;
  averageRating: number | null;
  platinumCount: number;
  fullCompletionCount: number;
  /** Hours of runs in the year without a date inside it (no month bucket). */
  hoursWithoutMonth: number;
  /** Always 12 entries, January first. */
  months: MonthHours[];
  experiences: YearExperience[];
  goty: RatedGame | null;
  topRated: RatedGame[];
  mostPlayed: MostPlayedGame[];
  topSagas: YearSagaStat[];
  topGenres: YearGenreStat[];
  surprises: RatedGameBrief[];
  disappointments: RatedGameBrief[];
  note: YearNote;
  /**
   * Diary hours of the year counted into online playtime: included in `totalHours` and `months`, never
   * in the run counts (absent from older APIs).
   */
  onlineHours?: number;
  /** Online games with diary hours in the year, most hours first (absent from older APIs). */
  onlineGames?: YearOnlineGame[];
  /** The other games tied on the GOTY's average, in ranking order; empty without a tie (absent on an older API). */
  gotyTies?: RatedGame[];
  /** The GOTY is the user's pick among the tied games, not the automatic one (more hours). */
  gotyChosen?: boolean;
}

/** A diary day with hours, from `/stats/activity` (`date` is YYYY-MM-DD). */
export interface ActivityDay {
  date: string;
  hours: number;
  gameCount: number;
}

/** A run of consecutive play days; dates are null when there is none. */
export interface Streak {
  length: number;
  startDate: string | null;
  endDate: string | null;
}

/** Diary activity on one weekday (`dayOfWeek` 1..7, Monday = 1). */
export interface WeekdayActivity {
  dayOfWeek: number;
  name: string;
  daysPlayed: number;
  hours: number;
}

/**
 * `GET /stats/activity?year=`: the year's diary days (play days only, oldest first). Streaks are
 * all-time; the current one is alive while its last day is yesterday, today or tomorrow (the server's UTC date can lag the user's).
 */
export interface ActivityStats {
  /** The year of the data; for the last 12 months, the current year. */
  year: number;
  /** First and last day of the data (YYYY-MM-DD): a calendar year or the last 12 months up to today. */
  from?: string;
  to?: string;
  totalHours: number;
  activeDays: number;
  days: ActivityDay[];
  currentStreak: Streak;
  longestStreak: Streak;
  /** Always 7 entries, Monday first. */
  weekdays: WeekdayActivity[];
}

export interface PlatformStat {
  platformId: number;
  name: string;
  color: string | null;
  family: string | null;
  /** Run hours plus online (diary) hours. */
  hours: number;
  runHours: number;
  onlineHours: number;
  gameCount: number;
  runCount: number;
  completedRunCount: number;
  /** PROBADO runs on the platform. Optional: absent from an older API. */
  triedRunCount?: number;
  ratedRunCount: number;
  averageRating: number | null;
}

export interface PlatformYearSlice {
  platformId: number;
  name: string;
  color: string | null;
  hours: number;
}

export interface PlatformYear {
  year: number;
  totalHours: number;
  unassignedOnlineHours: number;
  platforms: PlatformYearSlice[];
}

/** `GET /stats/by-platform?year=` (`year` null: all time). `byYear` always spans every year, oldest first. */
export interface PlatformStats {
  year: number | null;
  /** Online hours of games without a platform assigned. */
  unassignedOnlineHours: number;
  /** Most hours first. */
  platforms: PlatformStat[];
  byYear: PlatformYear[];
}

export interface DeveloperStat {
  developer: string;
  gameCount: number;
  hours: number;
  ratedGameCount: number;
  averageRating: number | null;
}

/** `GET /stats/by-developer` (all time). `topByRating` only ranks developers with `minRatedGames` rated games. */
export interface DeveloperStats {
  minRatedGames: number;
  topByHours: DeveloperStat[];
  topByRating: DeveloperStat[];
}

export interface ReleaseBucketStat {
  gameCount: number;
  hours: number;
  ratedGameCount: number;
  averageRating: number | null;
}

/** `decade` is the first year: 1990 covers 1990-1999. */
export interface ReleaseDecadeStat extends ReleaseBucketStat {
  decade: number;
}

export interface ReleaseYearStat extends ReleaseBucketStat {
  year: number;
}

/** `GET /stats/by-release-era` (all time). */
export interface ReleaseEraStats {
  byDecade: ReleaseDecadeStat[];
  byYear: ReleaseYearStat[];
  /** Games without a release date. */
  undatedGameCount: number;
}

export interface FinishedRun {
  experienceId: number;
  gameId: number;
  gameName: string;
  runLabel: string;
  /** 0: started and finished the same day. */
  days: number;
  /** The run's hours, 0 when unknown (absent from older APIs). */
  hours?: number;
}

/** `maxDays` null: open-ended (366+). */
export interface DaysBucket {
  label: string;
  minDays: number;
  maxDays: number | null;
  count: number;
  /** Distinct games of the bucket's runs (absent from older APIs). */
  gameCount?: number;
}

export interface TimeToFinish {
  sampleSize: number;
  averageDays: number | null;
  medianDays: number | null;
  fastest: FinishedRun | null;
  slowest: FinishedRun | null;
  /** Always 6: 0-7, 8-30, 31-90, 91-180, 181-365, 366+. */
  buckets: DaysBucket[];
}

export interface GenreAbandonment {
  genreId: number;
  genreName: string;
  completedCount: number;
  abandonedCount: number;
  /** 0..1 */
  abandonmentRate: number;
}

/** `maxHours` null: open-ended (60+). */
export interface HoursBucket {
  label: string;
  minHours: number;
  maxHours: number | null;
  runCount: number;
  ratedCount: number;
  averageRating: number | null;
  /** Distinct games of the bucket's runs (absent from older APIs). */
  gameCount?: number;
}

/** `GET /stats/completion?year=` (`year` null: all time). */
export interface CompletionStats {
  year: number | null;
  completedCount: number;
  abandonedCount: number;
  /** PROBADO runs in scope (a third slice of the finish ring). Optional: absent from an older API. */
  triedCount?: number;
  /** Mean hours of those PROBADO runs; null without any. Optional: absent from an older API. */
  triedAverageHours?: number | null;
  replayCount: number;
  timeToFinish: TimeToFinish;
  abandonmentByGenre: GenreAbandonment[];
  /** Always 4: <10, 10-30, 30-60, 60+. */
  hoursBuckets: HoursBucket[];
}

/** Ratings in [from, to); the last bucket is [10, 10]. */
export interface RatingBucket {
  from: number;
  to: number;
  count: number;
}

export interface GenreRating {
  genreId: number;
  genreName: string;
  ratedCount: number;
  averageRating: number;
}

export interface PlatformRating {
  platformId: number;
  name: string;
  color: string | null;
  ratedCount: number;
  averageRating: number;
}

/** `GET /stats/ratings?year=` (`year` null: all time). */
export interface RatingStats {
  year: number | null;
  bucketSize: number;
  ratedCount: number;
  mean: number | null;
  median: number | null;
  standardDeviation: number | null;
  /** Always 21 buckets: [0, 0.5) .. [9.5, 10), then [10, 10]. */
  histogram: RatingBucket[];
  byGenre: GenreRating[];
  byPlatform: PlatformRating[];
}

/** One run as `/stats/play-facts` sends it (library run filters). */
export interface RunFact {
  experienceId: number;
  gameId: number;
  platformId: number | null;
  /** ExperiencePeriod year (explicit year, else end date's, else start date's); null when unknown. */
  year: number | null;
  status: ExperienceStatus;
  hours: number;
  /** Days from start to end of a completed run with both dates; null otherwise. */
  daysToFinish: number | null;
  /**
   * Hours per year played (diary days, the rest spread from start to credits or postgame end), oldest
   * first. Optional: absent from an API deployed before it existed.
   */
  hoursByYear?: YearHours[];
  /** The run's own achievements, and whether its postgame is still being played. Absent from older APIs. */
  platinum?: boolean;
  fullCompletion?: boolean;
  postgame?: boolean;
  /** The run's own rating; null when unrated. Absent from older APIs. */
  rating?: number | null;
}

export interface YearHours {
  year: number;
  hours: number;
}

/** Online hours played on one platform. */
export interface OnlinePlatformHours {
  platformId: number;
  hours: number;
}

/** A year with counted online diary hours of a game, and its online playtime's platforms. */
export interface OnlineYearFact {
  gameId: number;
  year: number;
  platformIds: number[];
  /** The year's online hours, whole and per platform. Absent from older APIs. */
  hours?: number;
  platformHours?: OnlinePlatformHours[];
}

/** A game's online playtime (undated): its platforms and its own achievements. */
export interface OnlineGameFact {
  gameId: number;
  platformIds: number[];
  platinum: boolean;
  fullCompletion: boolean;
  /** All-time online hours, whole and per platform. Absent from older APIs. */
  hours?: number;
  platformHours?: OnlinePlatformHours[];
}

/** `GET /stats/play-facts`: every run's facts, the online play years and the online playtimes. */
export interface PlayFacts {
  runs: RunFact[];
  onlineYears: OnlineYearFact[];
  /** Absent from older APIs. */
  onlineGames?: OnlineGameFact[];
}
