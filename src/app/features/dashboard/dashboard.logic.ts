import type { LibraryStatusFilter } from '../games/library.logic';
import { ActivityDay, YearStat } from '../../core/models/stats.model';
import { Achievement, sortAchievements } from '../../shared/achievements/achievements';
import { todayIso } from '../../shared/utils/run-dates';

/** The library lists behind the dashboard's "Library ›" and "Pending ›" links (`games.ts` parses `status`). */
export const LIBRARY_LINKS: Readonly<Record<'playing' | 'pending', { status: LibraryStatusFilter }>> = {
  playing: { status: 'EN_CURSO' },
  pending: { status: 'PENDIENTE' },
};

/** Whole days between a `yyyy-MM-dd` date and `today` (local calendar days, never negative). */
export function daysSince(isoDate: string, today: Date): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.round((now - Date.UTC(y, m - 1, d)) / 86_400_000));
}

/** `date` moved by `days` local calendar days. */
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** The line under the greeting: runs in progress and this year's hours; null keys leave a part out. */
export interface ContextLine {
  playing: number | null;
  hours: number | null;
}

/** "{n} runs in progress · {h} in {year}": each part only when it has something; null when neither does. */
export function contextLine(playing: number | null, yearHours: number | null): ContextLine | null {
  const runs = playing !== null && playing > 0 ? playing : null;
  const hours = yearHours !== null && yearHours > 0 ? yearHours : null;
  return runs === null && hours === null ? null : { playing: runs, hours };
}

/** One day of "Your week": Monday first. */
export interface WeekDay {
  date: string;
  hours: number;
}

export interface WeekSummary {
  /** Monday to Sunday of the current week (days after today have 0 hours). */
  days: WeekDay[];
  total: number;
  previousTotal: number;
  /** Some hours were logged in the last 14 days (today included): otherwise the bars give way to a hint. */
  active: boolean;
}

/**
 * The current week (Monday to Sunday, in the user's local time) against the previous one, from the
 * diary days of `GET /stats/activity`.
 */
export function weekSummary(activity: readonly ActivityDay[], today: Date): WeekSummary {
  const hours = new Map<string, number>();
  for (const day of activity) hours.set(day.date, (hours.get(day.date) ?? 0) + day.hours);
  const at = (date: Date) => hours.get(todayIso(date)) ?? 0;
  // getDay(): Sunday 0 … Saturday 6; Monday-first offset.
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { date: todayIso(date), hours: at(date) };
  });
  const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  const previousTotal = sum(Array.from({ length: 7 }, (_, i) => at(addDays(monday, i - 7))));
  const active = Array.from({ length: 14 }, (_, i) => at(addDays(today, -i))).some((h) => h > 0);
  return { days, total: sum(days.map((d) => d.hours)), previousTotal, active };
}

/** "Your {year}": this year's hours against the best earlier year. */
export interface YearProgress {
  year: number;
  hours: number;
  /** Best earlier year with hours; null when this is the first one. */
  best: { year: number; hours: number } | null;
  /** 0..1 of the best earlier year (1 once matched). */
  progress: number;
  /** Hours left to match the best earlier year (0 once matched or passed). */
  remaining: number;
  /** Matched or passed the best earlier year. */
  isBest: boolean;
}

export function yearProgress(years: readonly YearStat[], year: number): YearProgress {
  const hours = years.find((y) => y.year === year)?.totalHours ?? 0;
  const earlier = years.filter((y) => y.year < year && y.totalHours > 0);
  // Ties keep the most recent year.
  const top = earlier.reduce<YearStat | null>((a, b) => (a === null || b.totalHours >= a.totalHours ? b : a), null);
  if (!top) return { year, hours, best: null, progress: 0, remaining: 0, isBest: false };
  const isBest = hours >= top.totalHours;
  return {
    year,
    hours,
    best: { year: top.year, hours: top.totalHours },
    progress: isBest ? 1 : hours / top.totalHours,
    remaining: isBest ? 0 : Math.round((top.totalHours - hours) * 100) / 100,
    isBest,
  };
}

/** What a locked achievement still needs is counted in (`dashboard.nextAchievement.left.{unit}`). */
export type AchievementUnit =
  | 'games'
  | 'runs'
  | 'completed'
  | 'replays'
  | 'hours'
  | 'rated'
  | 'platinums'
  | 'fullCompletions'
  | 'platforms'
  | 'years'
  | 'achievements';

/** Achievements whose target counts something nameable; the rest (yes/no or ratios) show their description. */
const ACHIEVEMENT_UNITS: Readonly<Record<string, AchievementUnit>> = {
  collector25: 'games',
  collector50: 'games',
  collector100: 'games',
  runs10: 'runs',
  runs50: 'runs',
  runs100: 'runs',
  runs250: 'runs',
  completed10: 'completed',
  completed25: 'completed',
  completed100: 'completed',
  firstReplay: 'replays',
  replays5: 'replays',
  replays10: 'replays',
  hours100: 'hours',
  hours500: 'hours',
  hours1000: 'hours',
  hours2500: 'hours',
  marathon50: 'hours',
  marathon: 'hours',
  marathon250: 'hours',
  online100: 'hours',
  online500: 'hours',
  critic: 'rated',
  masterpieces: 'rated',
  firstPlatinum: 'platinums',
  platinum5: 'platinums',
  platinumHunter: 'platinums',
  platinum25: 'platinums',
  firstFullCompletion: 'fullCompletions',
  fullCompletion5: 'fullCompletions',
  fullCompletion10: 'fullCompletions',
  fullCompletion25: 'fullCompletions',
  platforms: 'platforms',
  allPlatforms: 'platforms',
  years3: 'years',
  veteran: 'years',
  years10: 'years',
  streak3: 'years',
  streak5: 'years',
  legend: 'achievements',
};

export interface NextAchievement {
  /** The locked achievement with the most progress; null once every one is unlocked. */
  next: Achievement | null;
  /** What is left, in the achievement's unit; null when it has none (its description says it). */
  left: { unit: AchievementUnit; count: number } | null;
  unlocked: number;
  total: number;
}

/** The closest locked achievement (the first locked one in `sortAchievements` order) and the unlocked count. */
export function nextAchievement(list: readonly Achievement[]): NextAchievement {
  const next = sortAchievements(list).find((a) => !a.unlocked) ?? null;
  const unit = next ? ACHIEVEMENT_UNITS[next.id] : undefined;
  let left: NextAchievement['left'] = null;
  if (next && unit) {
    const missing = next.target - next.current;
    // Hours keep a decimal; everything else counts whole items.
    const count = unit === 'hours' ? Math.round(missing * 10) / 10 : Math.ceil(missing);
    left = count > 0 ? { unit, count } : null;
  }
  return { next, left, unlocked: list.filter((a) => a.unlocked).length, total: list.length };
}

/** The first `max` names of today's diary games and how many more there are ("+N"). */
export function shortList(names: readonly string[], max = 2): { names: string[]; more: number } {
  return { names: names.slice(0, max), more: Math.max(0, names.length - max) };
}
