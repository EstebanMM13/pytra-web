import { DaysBucket, HoursBucket } from '../../core/models/stats.model';
import {
  emphasize,
  finishOutOfTen,
  lengthRatingTrend,
  medianBucketIndex,
  naturalDuration,
  profileSegments,
  profileSentence,
} from './stats-style.logic';

describe('naturalDuration', () => {
  it('says days under a week', () => {
    expect(naturalDuration(3.4)).toEqual({ unit: 'days', count: 3 });
    expect(naturalDuration(0.2)).toEqual({ unit: 'days', count: 1 });
  });

  it('says one week, whole weeks and a half', () => {
    expect(naturalDuration(7)).toEqual({ unit: 'weeks', count: 1 });
    expect(naturalDuration(10)).toEqual({ unit: 'weeksHalf', count: 1 });
    expect(naturalDuration(14)).toEqual({ unit: 'weeks', count: 2 });
    expect(naturalDuration(18)).toEqual({ unit: 'weeksHalf', count: 2 });
  });

  it('says months from seven weeks', () => {
    expect(naturalDuration(48)).toEqual({ unit: 'weeks', count: 7 });
    expect(naturalDuration(49)).toEqual({ unit: 'months', count: 2 });
    expect(naturalDuration(130)).toEqual({ unit: 'months', count: 4 });
  });
});

describe('finishOutOfTen', () => {
  it('rounds the finish rate to runs out of ten', () => {
    expect(finishOutOfTen(0.68)).toBe(7);
    expect(finishOutOfTen(1)).toBe(10);
    expect(finishOutOfTen(0.04)).toBe(0);
  });
});

describe('profileSentence', () => {
  it('joins the clauses as a list, capitalised and closed with a full stop', () => {
    expect(profileSentence(['terminas 7', 'tardas 2', 'eres generoso'], 'es-ES')).toBe('Terminas 7, tardas 2 y eres generoso.');
    expect(profileSentence(['you finish 7', 'you take 2'], 'en-US')).toBe('You finish 7 and you take 2.');
    expect(profileSentence(['terminas 7'], 'es-ES')).toBe('Terminas 7.');
  });

  it('gives nothing without clauses', () => {
    expect(profileSentence([], 'es-ES')).toBeNull();
  });

  it('capitalises the first letter even when the sentence opens on a highlight', () => {
    expect(profileSentence([`${emphasize('siete')} de diez`], 'es-ES')).toBe(`${emphasize('Siete')} de diez.`);
  });
});

describe('profileSegments', () => {
  it('splits the highlighted values from the plain text', () => {
    expect(profileSegments(`Terminas ${emphasize('7 de cada 10')} partidas.`)).toEqual([
      { text: 'Terminas ', strong: false },
      { text: '7 de cada 10', strong: true },
      { text: ' partidas.', strong: false },
    ]);
  });
});

describe('medianBucketIndex', () => {
  const buckets: DaysBucket[] = [
    { label: '0-7', minDays: 0, maxDays: 7, count: 1 },
    { label: '8-30', minDays: 8, maxDays: 30, count: 1 },
    { label: '366+', minDays: 31, maxDays: null, count: 1 },
  ];

  it('finds the bucket holding the rounded median', () => {
    expect(medianBucketIndex(buckets, 7.4)).toBe(0);
    expect(medianBucketIndex(buckets, 7.6)).toBe(1);
    expect(medianBucketIndex(buckets, 400)).toBe(2);
  });

  it('gives -1 without a median', () => {
    expect(medianBucketIndex(buckets, null)).toBe(-1);
  });
});

describe('lengthRatingTrend', () => {
  const bucket = (averageRating: number | null): HoursBucket => ({
    label: 'x',
    minHours: 0,
    maxHours: null,
    runCount: 2,
    ratedCount: averageRating === null ? 0 : 2,
    averageRating,
  });

  it('reads longer runs rated higher, or lower', () => {
    expect(lengthRatingTrend([7, 7.5, 8, 8.4].map(bucket))).toBe('longer');
    expect(lengthRatingTrend([8.5, 8, null, 7.2].map(bucket))).toBe('shorter');
  });

  it('reads no trend when it zigzags, is flat or has too few rated buckets', () => {
    expect(lengthRatingTrend([7, 8, 7.5, 8.4].map(bucket))).toBeNull();
    expect(lengthRatingTrend([8, 8.1, 8.2, 8.2].map(bucket))).toBeNull();
    expect(lengthRatingTrend([7, null, null, 9].map(bucket))).toBeNull();
  });
});
