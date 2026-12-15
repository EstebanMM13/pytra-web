import { Game } from '../../core/models/game.model';
import { ActivityStats, GameRankings, InProgressExperience, StatsSummary, YearStat } from '../../core/models/stats.model';
import { gameRating } from '../games/library.logic';
import { longestWaiting } from '../stats/stats-games.logic';
import { daysSince } from './dashboard.logic';

/**
 * The line under the greeting. `key` is the copy (`dashboard.phrases.{key}`), except `overview`, which
 * joins the runs in progress and the year's hours (`dashboard.context.*`). Hours and ratings stay as
 * numbers: the component formats them with the user's locale and rating scale.
 */
export interface DailyPhrase {
  key: string;
  /** Picks the plural form. */
  count?: number;
  hours?: number;
  rating?: number;
  /** Runs in progress, only on `overview`; null leaves that part out (as null hours do). */
  playing?: number | null;
  params?: Record<string, string | number>;
}

/** What the phrases are made of, all of it already loaded by Home; null when unavailable. */
export interface PhraseInput {
  playing: readonly InProgressExperience[] | null;
  byYear: readonly YearStat[] | null;
  summary: StatsSummary | null;
  games: readonly Game[] | null;
  rankings: GameRankings | null;
  activity: ActivityStats | null;
  today: Date;
}

/** Days a run must be going on, or a game waiting, to be worth a phrase. */
const LONG_RUN_DAYS = 2;
const LONG_WAIT_DAYS = 7;
/** Days in a row from which a streak is worth a phrase. */
const MIN_STREAK = 2;

/**
 * Every phrase the user's data supports, in a stable order that alternates subjects, so consecutive
 * days do not talk about the same thing. Never empty: two of them need no data.
 */
export function phraseCandidates({ playing, byYear, summary, games, rankings, activity, today }: PhraseInput): DailyPhrase[] {
  const out: DailyPhrase[] = [];
  const add = (when: unknown, phrase: () => DailyPhrase) => {
    if (when) out.push(phrase());
  };

  const thisYear = today.getFullYear();
  const years = (byYear ?? []).filter((y) => y.totalHours > 0);
  const current = years.find((y) => y.year === thisYear);
  const last = years.find((y) => y.year === thisYear - 1);
  const bestYear = years.length >= 2 ? years.reduce((a, b) => (b.totalHours > a.totalHours ? b : a)) : null;
  const runs = playing?.length ?? 0;
  const dated = (playing ?? []).filter((r) => r.startDate).sort((a, b) => a.startDate!.localeCompare(b.startDate!));
  const oldest = dated[0];
  const newest = dated.length > 1 ? dated[dated.length - 1] : undefined;
  const oldestDays = oldest ? daysSince(oldest.startDate!, today) : 0;
  const played = (games ?? []).filter((g) => (g.totalHours ?? 0) > 0);
  const mostPlayed = [...played].sort((a, b) => b.totalHours! - a.totalHours!)[0];
  // Ties go to the game with more hours.
  const bestRated = (games ?? [])
    .filter((g) => gameRating(g) !== null)
    .sort((a, b) => gameRating(b)! - gameRating(a)! || (b.totalHours ?? 0) - (a.totalHours ?? 0))[0];
  const waiting = longestWaiting(rankings?.longestPending ?? [], today, 1)[0];
  const replayed = rankings?.mostReplayed?.[0];
  const daily = rankings?.mostDaysPlayed?.[0];
  const longestRun = rankings?.longestRuns?.[0];
  const gem = rankings?.shortGems?.[0];
  const streak = activity?.currentStreak.length ?? 0;
  const record = activity?.longestStreak.length ?? 0;
  const totalHours = summary ? summary.totalSingleplayerHours + summary.totalOnlineHours : 0;

  add(runs || current, () => ({
    key: 'overview',
    playing: runs || null,
    hours: current?.totalHours,
    params: { year: thisYear },
  }));
  add(bestRated, () => ({ key: 'bestRating', rating: gameRating(bestRated)!, params: { game: bestRated.name } }));
  add(summary?.totalPlatinums, () => ({ key: 'platinums', count: summary!.totalPlatinums }));
  add(oldestDays >= LONG_RUN_DAYS, () => ({ key: 'longRun', count: oldestDays, params: { game: oldest.gameName } }));
  add(bestYear, () => ({ key: 'bestYear', params: { year: bestYear!.year } }));
  add(true, () => ({ key: 'whatToday' }));
  add(mostPlayed, () => ({ key: 'mostPlayed', hours: mostPlayed.totalHours!, params: { game: mostPlayed.name } }));
  add(summary?.completedCount, () => ({ key: 'completed', count: summary!.completedCount }));
  add(waiting && waiting.days >= LONG_WAIT_DAYS, () => ({
    key: 'waiting',
    count: waiting.days,
    params: { game: waiting.gameName },
  }));
  add(streak >= MIN_STREAK, () => ({ key: 'streak', count: streak }));
  add(totalHours, () => ({ key: 'totalHours', hours: totalHours }));
  add(replayed, () => ({ key: 'mostReplayed', count: replayed!.runCount, params: { game: replayed!.gameName } }));
  add(current?.experienceCount, () => ({ key: 'yearRuns', count: current!.experienceCount, params: { year: thisYear } }));
  add(gem, () => ({ key: 'shortGem', hours: gem!.hours, params: { game: gem!.gameName } }));
  add(summary?.totalGames, () => ({ key: 'library', count: summary!.totalGames }));
  add(newest, () => ({ key: 'latestRun', params: { game: newest!.gameName } }));
  add(summary?.averageRating, () => ({ key: 'averageRating', rating: summary!.averageRating! }));
  add(current && last && current.totalHours > last.totalHours, () => ({
    key: 'moreThanLastYear',
    hours: current!.totalHours - last!.totalHours,
    params: { year: thisYear - 1 },
  }));
  add(true, () => ({ key: 'oneMore' }));
  add(longestRun, () => ({ key: 'longestRun', hours: longestRun!.hours, params: { game: longestRun!.gameName } }));
  add(summary?.totalFullCompletions, () => ({ key: 'fullCompletions', count: summary!.totalFullCompletions }));
  add(daily, () => ({ key: 'mostDays', count: daily!.days, params: { game: daily!.gameName } }));
  add(summary?.replayCount, () => ({ key: 'replays', count: summary!.replayCount }));
  add(record >= MIN_STREAK && record > streak, () => ({ key: 'longestStreak', count: record }));
  return out;
}

/** The day's phrase: the next one of the list each local day, so it only repeats after all of them. */
export function dailyPhrase(input: PhraseInput): DailyPhrase {
  const { today } = input;
  const candidates = phraseCandidates(input);
  const day = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000;
  return candidates[day % candidates.length];
}
