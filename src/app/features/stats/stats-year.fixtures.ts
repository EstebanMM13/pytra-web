import { YearExperience, YearSummary } from '../../core/models/stats.model';

/** A year summary for the specs: one completed run's figures, nothing ranked. */
export function yearSummary(partial: Partial<YearSummary> = {}): YearSummary {
  return {
    year: 2025,
    totalHours: 50,
    experienceCount: 1,
    completedCount: 1,
    abandonedCount: 0,
    averageRating: 9,
    platinumCount: 0,
    fullCompletionCount: 0,
    hoursWithoutMonth: 0,
    months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: i === 2 ? 50 : 0 })),
    experiences: [],
    goty: null,
    topRated: [],
    mostPlayed: [],
    topSagas: [],
    topGenres: [],
    surprises: [],
    disappointments: [],
    note: { summary: null, highlights: null, updatedAt: null },
    ...partial,
  };
}

/** A completed, rated run of a year. */
export function yearRun(gameId: number, gameName: string, coverImageUrl: string | null): YearExperience {
  return {
    experienceId: gameId * 10,
    gameId,
    gameName,
    coverImageUrl,
    runLabel: 'Run 1',
    status: 'COMPLETADO',
    hours: 20,
    rating: 9,
    platinum: false,
    fullCompletion: false,
  } as YearExperience;
}
