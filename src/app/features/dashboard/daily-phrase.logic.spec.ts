import { Game } from '../../core/models/game.model';
import { ActivityStats, GameRankings, InProgressExperience, StatsSummary, YearStat } from '../../core/models/stats.model';
import es from '../../../../public/i18n/es.json';
import en from '../../../../public/i18n/en.json';
import { PhraseInput, dailyPhrase, phraseCandidates } from './daily-phrase.logic';

const TODAY = new Date(2026, 11, 16, 9, 0);

const run = (gameName: string, startDate: string | null): InProgressExperience => ({ gameName, startDate }) as InProgressExperience;
const year = (y: number, totalHours: number, experienceCount = 1): YearStat => ({
  year: y,
  totalHours,
  experienceCount,
  averageRating: null,
});
const game = (name: string, totalHours: number, averageRating: number | null): Game => ({ name, totalHours, averageRating }) as Game;
const streaks = (current: number, longest: number): ActivityStats =>
  ({ currentStreak: { length: current }, longestStreak: { length: longest } }) as ActivityStats;

const empty: PhraseInput = { playing: [], byYear: [], summary: null, games: [], rankings: null, activity: null, today: TODAY };

const full: PhraseInput = {
  playing: [run('Hades II', '2026-12-10'), run('Elden Ring', '2026-11-01'), run('Undated', null)],
  byYear: [year(2024, 500), year(2025, 300), year(2026, 394, 21)],
  summary: {
    totalGames: 450,
    totalSagas: 30,
    totalExperiences: 243,
    totalSingleplayerHours: 3000,
    totalOnlineHours: 700,
    totalPlatinums: 12,
    totalFullCompletions: 5,
    averageRating: 8.1,
    replayCount: 9,
    completedCount: 180,
    abandonedCount: 3,
    inProgressCount: 3,
  } as StatsSummary,
  games: [game('Short', 10, 9.5), game('Long', 80, 9.5), game('Apex', 900, 7), game('Unrated', 5, null)],
  rankings: {
    mostReplayed: [{ gameId: 1, gameName: 'Resident Evil 4', runCount: 6, hours: 60 }],
    longestRuns: [{ experienceId: 1, gameId: 2, gameName: 'Persona 5', runLabel: null, hours: 120 }],
    shortGems: [{ gameId: 3, gameName: 'Inside', rating: 9, hours: 4 }],
    mostDaysPlayed: [{ gameId: 4, gameName: 'Apex', days: 90 }],
    longestPending: [{ gameId: 5, gameName: 'Outer Wilds', experienceId: null, runLabel: null, pendingSince: '2026-12-01T09:00:00' }],
  },
  activity: streaks(4, 12),
  today: TODAY,
};

const keys = (input: PhraseInput) => phraseCandidates(input).map((p) => p.key);
const find = (input: PhraseInput, key: string) => phraseCandidates(input).find((p) => p.key === key);

describe('phraseCandidates', () => {
  it('offers every phrase the data supports, each once', () => {
    const all = keys(full);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(24);
  });

  it('keeps only the ones without data for an empty library', () => {
    expect(keys(empty)).toEqual(['whatToday', 'oneMore']);
    expect(keys({ ...empty, playing: null, byYear: null, games: null })).toEqual(['whatToday', 'oneMore']);
  });

  it('fills each phrase from its own figure', () => {
    expect(find(full, 'overview')).toEqual({ key: 'overview', playing: 3, hours: 394, params: { year: 2026 } });
    expect(find(full, 'longRun')).toEqual({ key: 'longRun', count: 45, params: { game: 'Elden Ring' } });
    expect(find(full, 'latestRun')).toEqual({ key: 'latestRun', params: { game: 'Hades II' } });
    expect(find(full, 'bestYear')).toEqual({ key: 'bestYear', params: { year: 2024 } });
    expect(find(full, 'moreThanLastYear')).toEqual({ key: 'moreThanLastYear', hours: 94, params: { year: 2025 } });
    expect(find(full, 'yearRuns')).toEqual({ key: 'yearRuns', count: 21, params: { year: 2026 } });
    expect(find(full, 'totalHours')).toEqual({ key: 'totalHours', hours: 3700 });
    // Ties on the best rating go to the game with more hours.
    expect(find(full, 'bestRating')).toEqual({ key: 'bestRating', rating: 9.5, params: { game: 'Long' } });
    expect(find(full, 'mostPlayed')).toEqual({ key: 'mostPlayed', hours: 900, params: { game: 'Apex' } });
    expect(find(full, 'waiting')).toEqual({ key: 'waiting', count: 15, params: { game: 'Outer Wilds' } });
    expect(find(full, 'streak')).toEqual({ key: 'streak', count: 4 });
    expect(find(full, 'longestStreak')).toEqual({ key: 'longestStreak', count: 12 });
  });

  it('leaves out phrases that would say nothing', () => {
    const one = { ...empty, playing: [run('New', '2026-12-15')], byYear: [year(2025, 50), year(2026, 10)], activity: streaks(1, 1) };
    // A run started yesterday, fewer hours than last year and a one-day streak are not worth a phrase.
    expect(keys(one)).not.toContain('longRun');
    expect(keys(one)).not.toContain('latestRun');
    expect(keys(one)).not.toContain('moreThanLastYear');
    expect(keys(one)).not.toContain('streak');
    expect(keys(one)).not.toContain('longestStreak');
    expect(keys({ ...one, byYear: [year(2026, 10)] })).not.toContain('bestYear');
    // The current streak is already the record: said once.
    expect(keys({ ...full, activity: streaks(12, 12) })).not.toContain('longestStreak');
  });

  it('has its copy in both languages', () => {
    for (const { key } of phraseCandidates(full).filter((p) => p.key !== 'overview')) {
      expect(es.dashboard.phrases, key).toHaveProperty(key);
      expect(en.dashboard.phrases, key).toHaveProperty(key);
    }
  });
});

describe('dailyPhrase', () => {
  const on = (y: number, m: number, d: number, hour = 9) => dailyPhrase({ ...full, today: new Date(y, m, d, hour) }).key;

  it('keeps the phrase all day and changes it the next one, also across years', () => {
    expect(on(2026, 11, 16, 0)).toBe(on(2026, 11, 16, 23));
    for (let d = 1; d <= 60; d++) expect(on(2026, 11, d)).not.toBe(on(2026, 11, d + 1));
  });

  it('goes through all of them before repeating', () => {
    const total = phraseCandidates(full).length;
    // 8 to 31 December: the same phrases apply on all of them.
    const seen = new Set(Array.from({ length: total }, (_, i) => on(2026, 11, 8 + i)));
    expect(seen.size).toBe(total);
  });
});
