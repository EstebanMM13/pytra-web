import { Genre } from './genre.model';
import { ExperienceStatus } from './experience.model';
import { LegacyPlatformCode, PlatformRef } from './platform.model';

export type GameCategory = 'SINGLEPLAYER' | 'ONLINE' | 'HYBRID';
export type ReviewStatus = 'PENDING_REVIEW' | 'CONFIRMED';

export interface Game {
  id: number;
  name: string;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  category: GameCategory | null;
  sagaId: number | null;
  sagaName: string | null;
  /** Base game when this game is a DLC of it; null (or absent, older APIs): a standalone game. */
  parentGameId?: number | null;
  /** Name of the base game (`parentGameId`). */
  parentGameName?: string | null;
  coverImageUrl: string | null;
  reviewStatus: ReviewStatus;
  genres: Genre[];
  updatedAt: string;

  // Aggregates over the game's runs and online playtime, sent by GET /games and /games/{id};
  // null (or absent) on other responses such as Steam pending games.
  /** Number of runs (online playtime is not a run). */
  experienceCount?: number | null;
  /** Run hours plus online hours. */
  totalHours?: number | null;
  /** Best of the run ratings and the online general rating. */
  bestRating?: number | null;
  /**
   * Mean of every run rating and the online general rating, each once: the game's rating in the
   * library (see `gameRating`). Absent from older APIs.
   */
  averageRating?: number | null;
  /** In the backlog ("Pendiente"): the user plans to play it. Absent from older APIs. */
  backlog?: boolean | null;
  lastExperienceStatus?: ExperienceStatus | null;
  /** The last run is COMPLETADO and its postgame is still being played. Absent from older APIs. */
  lastExperiencePostgame?: boolean | null;
  lastPlayedYear?: number | null;
  hasPlatinum?: boolean | null;
  /** Some run is flagged 100% (every trophy/achievement obtained). */
  hasFullCompletion?: boolean | null;
  /** Legacy enum codes of the game's platforms (kept by the API for old clients); use platformRefs. */
  platforms?: LegacyPlatformCode[] | null;
  /** Catalog platforms of the game's runs and online playtime, distinct, in catalog order. */
  platformRefs?: PlatformRef[] | null;
  /** Date (`yyyy-MM-dd`) of the most recent run activity; null when unknown. */
  lastPlayedAt?: string | null;
  /** Date (`yyyy-MM-dd`) of the most recent run or online session; null when unknown. */
  lastActivityAt?: string | null;
}

export interface GameRequest {
  name: string;
  developer?: string | null;
  publisher?: string | null;
  releaseDate?: string | null;
  category: GameCategory;
  sagaId?: number | null;
  /**
   * Base game when this game is a DLC of it; null for a standalone game. Like `sagaId`, an update
   * without it clears it, so edits always send the current value.
   */
  parentGameId?: number | null;
  coverImageUrl?: string | null;
  genreIds?: number[];
  /** In the backlog ("Pendiente"). Omitted: the API keeps the current value. */
  backlog?: boolean;
}
