import { HttpErrorResponse } from '@angular/common/http';
import {
  manualLinkErrorKey,
  withFillStarting,
  ENRICHMENT_POLL_MAX_MS,
  EnrichmentProgress,
  enrichmentCount,
  mergePending,
  mergePolledStatus,
  shouldKeepPolling,
} from './sync.logic';

const progress = (overrides: Partial<EnrichmentProgress> = {}): EnrichmentProgress => ({
  active: true,
  processed: 0,
  total: 0,
  ...overrides,
});

describe('shouldKeepPolling', () => {
  it('keeps polling while the fill is active', () => {
    expect(shouldKeepPolling(progress(), 0)).toBe(true);
  });

  it('stops once the fill is done or the API does not report it', () => {
    expect(shouldKeepPolling(progress({ active: false }), 0)).toBe(false);
    expect(shouldKeepPolling(undefined, 0)).toBe(false);
    expect(shouldKeepPolling(null, 0)).toBe(false);
  });

  it('stops at the time cap even if the fill is still active', () => {
    expect(shouldKeepPolling(progress(), ENRICHMENT_POLL_MAX_MS - 1)).toBe(true);
    expect(shouldKeepPolling(progress(), ENRICHMENT_POLL_MAX_MS)).toBe(false);
  });
});

describe('mergePending', () => {
  it('takes the fresh rows in the server order', () => {
    const fresh = [
      { id: 1, name: 'A (filled)' },
      { id: 3, name: 'C' },
    ];

    expect(mergePending(fresh, new Set())).toEqual(fresh);
  });

  it('never brings back rows confirmed or ignored here meanwhile', () => {
    const fresh = [{ id: 1 }, { id: 2 }, { id: 3 }];

    expect(mergePending(fresh, new Set([2]))).toEqual([{ id: 1 }, { id: 3 }]);
  });
});

describe('mergePolledStatus', () => {
  const local = { pendingCount: 1, ignoredCount: 3, enrichment: progress({ processed: 1, total: 4 }) };
  const polled = { pendingCount: 2, ignoredCount: 2, enrichment: progress({ processed: 2, total: 4 }) };

  it('takes the polled status when no local change happened meanwhile', () => {
    expect(mergePolledStatus(local, polled, false)).toEqual(polled);
  });

  it('keeps the local counters of a stale answer but takes its fill progress', () => {
    expect(mergePolledStatus(local, polled, true)).toEqual({ ...local, enrichment: polled.enrichment });
  });

  it('takes a stale answer as is when nothing is shown yet', () => {
    expect(mergePolledStatus(null, polled, true)).toEqual(polled);
  });
});

describe('enrichmentCount', () => {
  it('gives the count while a running fill knows its total', () => {
    expect(enrichmentCount(progress({ processed: 4, total: 10 }))).toEqual({ processed: 4, total: 10 });
  });

  it('has no count while queued or idle', () => {
    expect(enrichmentCount(progress({ total: 0 }))).toBeNull();
    expect(enrichmentCount(progress({ active: false, processed: 2, total: 2 }))).toBeNull();
    expect(enrichmentCount(undefined)).toBeNull();
  });

  it('never shows more processed than total', () => {
    expect(enrichmentCount(progress({ processed: 12, total: 10 }))).toEqual({ processed: 10, total: 10 });
  });
});

describe('withFillStarting', () => {
  it('marks the fill as active with no count yet', () => {
    expect(withFillStarting({ enrichment: null }).enrichment).toEqual({ active: true, processed: 0, total: 0 });
  });

  it('keeps the progress of a fill already running', () => {
    const enrichment = { active: true, processed: 3, total: 9 };
    expect(withFillStarting({ enrichment }).enrichment).toBe(enrichment);
  });
});

describe('manualLinkErrorKey', () => {
  const codes = { SYNC_IN_PROGRESS: 'psn.errors.syncInProgress', PSN_UNAVAILABLE: 'psn.errors.unavailable' };
  const error = (status: number, message = '') => new HttpErrorResponse({ status, error: { message } });

  it('keeps the platform messages (a running sync answers 409 too)', () => {
    expect(manualLinkErrorKey(error(409, 'SYNC_IN_PROGRESS'), codes, false)).toBe('psn.errors.syncInProgress');
    expect(manualLinkErrorKey(error(503, 'PSN_UNAVAILABLE'), codes, true)).toBe('psn.errors.unavailable');
  });

  it('explains that the library game already has a title of that platform', () => {
    expect(manualLinkErrorKey(error(409, 'Game already linked on this platform'), codes, false)).toBe(
      'sync.link.errors.taken',
    );
  });

  it('explains that an ignored title is no longer in the platform library', () => {
    expect(manualLinkErrorKey(error(404), codes, true)).toBe('sync.link.errors.notInLibrary');
    expect(manualLinkErrorKey(error(404), codes, false)).toBe('sync.link.errors.generic');
    expect(manualLinkErrorKey(error(500), codes, true)).toBe('sync.link.errors.generic');
  });
});
