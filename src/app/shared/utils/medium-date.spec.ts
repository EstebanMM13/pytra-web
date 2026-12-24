import { formatMediumDate } from './medium-date';

describe('formatMediumDate', () => {
  it('formats an ISO local date-time per language', () => {
    expect(formatMediumDate('2026-10-24T10:00:00.123456', 'en')).toBe('Oct 24, 2026');
    expect(formatMediumDate('2026-10-24T10:00:00', 'es')).toContain('2026');
  });

  it('returns null for missing or invalid values', () => {
    expect(formatMediumDate(null, 'en')).toBeNull();
    expect(formatMediumDate('not a date', 'en')).toBeNull();
  });
});
