import { DaysBucket, HoursBucket } from '../../core/models/stats.model';

// ---------------------------------------------------------------------------------------------
// "Your profile": the sentence at the top of the style tab
// ---------------------------------------------------------------------------------------------

/** How a median time to finish is said: days, (half) weeks or months. */
export type ProfileDurationUnit = 'days' | 'weeks' | 'weeksHalf' | 'months';

/** A duration in natural words: `weeksHalf` with `count` 2 is "two and a half weeks". */
export interface ProfileDuration {
  unit: ProfileDurationUnit;
  count: number;
}

const WEEK_DAYS = 7;
/** From this many days a duration is said in months (seven weeks read better as "two months"). */
const MONTHS_FROM_DAYS = 49;
const MONTH_DAYS = 30.44;

/**
 * A number of days as people say it: days under a week (at least one), weeks to the nearest half
 * under seven weeks (18 days: two and a half weeks), whole months from there on.
 */
export function naturalDuration(days: number): ProfileDuration {
  const whole = Math.max(1, Math.round(days));
  if (whole < WEEK_DAYS) return { unit: 'days', count: whole };
  if (whole < MONTHS_FROM_DAYS) {
    const halves = Math.round((whole / WEEK_DAYS) * 2);
    return halves % 2 === 0 ? { unit: 'weeks', count: halves / 2 } : { unit: 'weeksHalf', count: (halves - 1) / 2 };
  }
  return { unit: 'months', count: Math.round(whole / MONTH_DAYS) };
}

/** A finish rate (0..1) as runs out of ten ("7 out of 10"). */
export function finishOutOfTen(rate: number): number {
  return Math.round(rate * 10);
}

const MARK_START = '';
const MARK_END = '';

/** Marks a value of the profile sentence to be highlighted (see `profileSegments`). */
export function emphasize(value: string): string {
  return `${MARK_START}${value}${MARK_END}`;
}

/**
 * The profile clauses as one sentence in the UI language ("a, b y c" / "a, b, and c"), its first
 * letter capitalised and a full stop at the end; null without any clause.
 */
export function profileSentence(clauses: readonly string[], locale: string): string | null {
  if (!clauses.length) return null;
  const joined = new Intl.ListFormat(locale, { type: 'conjunction', style: 'long' }).format(clauses);
  return `${joined.replace(/^(?)(.)/u, (_, mark: string, first: string) => mark + first.toUpperCase())}.`;
}

/** One piece of the profile sentence: plain text or a highlighted value. */
export interface ProfileSegment {
  text: string;
  strong: boolean;
}

/** The sentence split into its plain text and the values marked with `emphasize`. */
export function profileSegments(sentence: string): ProfileSegment[] {
  return sentence
    .split(/([^]*)/u)
    .filter((piece) => piece.length > 0)
    .map((piece) =>
      piece.startsWith(MARK_START) ? { text: piece.slice(1, -1), strong: true } : { text: piece, strong: false },
    );
}

// ---------------------------------------------------------------------------------------------
// How you play
// ---------------------------------------------------------------------------------------------

/** Index of the days-to-finish bucket holding the (rounded) median, -1 without a median. */
export function medianBucketIndex(buckets: readonly DaysBucket[], median: number | null | undefined): number {
  if (median === null || median === undefined) return -1;
  const days = Math.round(median);
  return buckets.findIndex((b) => days >= b.minDays && (b.maxDays === null || days <= b.maxDays));
}

/** Rated length buckets needed to read a trend. */
const MIN_TREND_BUCKETS = 3;
/** Least gap (stored points) between the shortest and longest rated buckets for a clear trend. */
const MIN_TREND_GAP = 0.5;

/**
 * Whether longer runs get better ratings ('longer') or worse ('shorter'): only when the rated
 * buckets' averages move one way all along and the ends differ by at least half a point.
 */
export function lengthRatingTrend(buckets: readonly HoursBucket[]): 'longer' | 'shorter' | null {
  const averages = buckets
    .filter((b) => b.ratedCount > 0 && b.averageRating !== null)
    .map((b) => b.averageRating as number);
  if (averages.length < MIN_TREND_BUCKETS) return null;
  const rising = averages.every((value, i) => i === 0 || value >= averages[i - 1]);
  const falling = averages.every((value, i) => i === 0 || value <= averages[i - 1]);
  const gap = averages[averages.length - 1] - averages[0];
  if (rising && gap >= MIN_TREND_GAP) return 'longer';
  if (falling && -gap >= MIN_TREND_GAP) return 'shorter';
  return null;
}
