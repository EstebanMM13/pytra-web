import { ActivityDay, RatingBucket, YearStat } from '../../core/models/stats.model';
import { DiaryLevel, intensityLevel } from '../diary/diary.logic';
import { columnHeights, histogramColumns, isoToUtcDate } from './stats.logic';

const DAY_MS = 86_400_000;

/** One year of the summary's hours chart. */
export interface YearColumn {
  year: number;
  hours: number;
  /** Short axis label: 2014 -> "'14". */
  label: string;
  /** Column height, 0..100 of the busiest year. */
  height: number;
}

/** The played years (any hours), oldest first, as columns scaled to the busiest one. */
export function yearColumns(years: readonly YearStat[]): YearColumn[] {
  const played = [...years].filter((y) => y.totalHours > 0).sort((a, b) => a.year - b.year);
  const heights = columnHeights(played.map((y) => y.totalHours));
  return played.map((y, i) => ({
    year: y.year,
    hours: y.totalHours,
    label: `'${String(y.year).slice(-2)}`,
    height: heights[i],
  }));
}

/** One day of the activity strip. */
export interface HeatDay {
  date: string;
  hours: number;
  level: DiaryLevel;
}

/** The last weeks of activity: columns Monday to Sunday, the last one this week. */
export interface HeatWeeks {
  /** One column per week, oldest first, seven days each; days after today are null. */
  weeks: (HeatDay | null)[][];
  /** First day drawn (a Monday). */
  start: string;
  /** Days with any hours among those drawn. */
  activeDays: number;
}

function isoOf(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** The `count` weeks up to the one of `today` (YYYY-MM-DD), as heat-map columns. */
export function heatWeeks(days: readonly ActivityDay[], today: string, count: number): HeatWeeks {
  const byDate = new Map(days.map((day) => [day.date, day.hours]));
  const end = isoToUtcDate(today).getTime();
  const monday = end - ((new Date(end).getUTCDay() + 6) % 7) * DAY_MS;
  const start = monday - (count - 1) * 7 * DAY_MS;
  let activeDays = 0;
  const weeks = Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const time = start + (w * 7 + d) * DAY_MS;
      if (time > end) return null;
      const date = isoOf(time);
      const hours = byDate.get(date) ?? 0;
      if (hours > 0) activeDays++;
      return { date, hours, level: intensityLevel(hours) };
    }),
  );
  return { weeks, start: isoOf(start), activeDays };
}

/** One whole-point column of the summary's ratings histogram. */
export interface RatingColumn {
  /** The column's whole point on the stored scale (1..10; 10 is the perfect tens). */
  point: number;
  count: number;
  height: number;
}

/**
 * Whole-point rating columns 1..10 (ratings under 1 join the 1s), heights scaled to the biggest;
 * empty when nothing is rated.
 */
export function ratingColumns(histogram: readonly RatingBucket[]): RatingColumn[] {
  const grouped = histogramColumns(histogram, true);
  if (!grouped.some((c) => c.count > 0)) return [];
  const counts = grouped.slice(1).map((c) => c.count);
  counts[0] += grouped[0].count;
  const heights = columnHeights(counts);
  return counts.map((count, i) => ({ point: i + 1, count, height: heights[i] }));
}
