import { HttpErrorResponse } from '@angular/common/http';
import { describeApiError } from './api-error';

function httpError(status: number, error: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('describeApiError', () => {
  const fallback = 'game.saveError';

  it('names the duplicate instead of guessing', () => {
    expect(describeApiError(httpError(409, { message: 'Game already exists' }), fallback)).toEqual({
      key: 'errors.duplicateGame',
    });
    expect(describeApiError(httpError(409, { message: 'Saga already exists' }), fallback)?.key).toBe(
      'errors.duplicateSaga',
    );
  });

  it('maps platform limits and other stable codes', () => {
    expect(describeApiError(httpError(409, { message: 'PLATFORM_CATALOG_FULL' }), fallback)?.key).toBe(
      'errors.platformCatalogFull',
    );
    expect(describeApiError(httpError(429, { message: 'GENRE_RATE_LIMITED' }), fallback)?.key).toBe(
      'errors.genreRateLimited',
    );
    expect(describeApiError(httpError(409, { message: 'GENRE_CATALOG_FULL' }), fallback)?.key).toBe(
      'errors.genreCatalogFull',
    );
    expect(describeApiError(httpError(429, { message: 'PLATFORM_RATE_LIMITED' }), fallback)?.key).toBe(
      'errors.platformRateLimited',
    );
    expect(describeApiError(httpError(400, { message: 'INVALID_PLATFORM' }), fallback)?.key).toBe(
      'errors.invalidPlatform',
    );
    expect(describeApiError(httpError(400, { message: 'ONLINE_GAME_RUN' }), fallback)?.key).toBe('game.onlineNoRuns');
  });

  it('explains a known validation field, or shows the raw field message', () => {
    const known = httpError(400, { message: 'Validation failed', fieldErrors: { releaseDate: 'must be at most 10 years' } });
    expect(describeApiError(known, fallback)).toEqual({ key: 'errors.fields.releaseDate' });
    const other = httpError(400, { message: 'Validation failed', fieldErrors: { summary: 'too long' } });
    expect(describeApiError(other, fallback)).toEqual({
      key: 'errors.field',
      params: { field: 'summary', message: 'too long' },
    });
  });

  it('explains why the chosen base game of a DLC was refused', () => {
    const parent = (rule: string) =>
      httpError(400, { message: 'INVALID_PARENT_GAME', fieldErrors: { parentGameId: rule } });
    expect(describeApiError(parent('PARENT_IS_DLC'), fallback)).toEqual({ key: 'errors.parentGame.PARENT_IS_DLC' });
    expect(describeApiError(parent('GAME_HAS_DLCS'), fallback)).toEqual({ key: 'errors.parentGame.GAME_HAS_DLCS' });
    expect(describeApiError(parent('SOMETHING_NEW'), fallback)).toEqual({ key: 'errors.parentGame.generic' });
  });

  it('explains run date and year validation errors', () => {
    const dates = (field: string) => httpError(400, { message: 'Validation failed', fieldErrors: { [field]: 'x' } });
    expect(describeApiError(dates('startDate'), fallback)).toEqual({ key: 'errors.fields.runDates' });
    expect(describeApiError(dates('endDate'), fallback)).toEqual({ key: 'errors.fields.runDates' });
    expect(describeApiError(dates('year'), fallback)).toEqual({ key: 'errors.fields.runYear' });
  });

  it('reports network and server failures', () => {
    expect(describeApiError(httpError(0), fallback)?.key).toBe('errors.network');
    expect(describeApiError(httpError(503), fallback)?.key).toBe('errors.server');
    expect(describeApiError(httpError(409, { message: 'something else' }), fallback)?.key).toBe('errors.conflict');
    expect(describeApiError(httpError(429), fallback)?.key).toBe('errors.tooManyRequests');
  });

  it('stays quiet when the error was already handled (demo read-only, expired session)', () => {
    expect(describeApiError(httpError(403, { message: 'DEMO_READ_ONLY' }), fallback)).toBeNull();
    expect(describeApiError(httpError(401), fallback)).toBeNull();
  });

  it('falls back to the caller key otherwise', () => {
    expect(describeApiError(httpError(400, { message: 'Nope' }), fallback)?.key).toBe(fallback);
    expect(describeApiError(new Error('boom'), fallback)?.key).toBe(fallback);
    expect(describeApiError(httpError(400, { message: 'constructor' }), fallback)?.key).toBe(fallback);
  });
});
