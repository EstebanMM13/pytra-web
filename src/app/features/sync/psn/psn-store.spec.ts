import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Experience } from '../../../core/models/experience.model';
import { Game } from '../../../core/models/game.model';
import { PsnPendingGame, PsnStatus, PsnSyncResult } from '../../../core/models/psn.model';
import { DemoModeService } from '../../../core/services/demo-mode.service';
import { ExperienceService } from '../../../core/services/experience.service';
import { PsnService } from '../../../core/services/psn.service';
import { RunFormLauncher } from '../../../core/services/run-form-launcher.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { PSN_RUN_LABEL } from './psn.logic';
import { PsnStore } from './psn-store';

const status = (overrides: Partial<PsnStatus> = {}): PsnStatus => ({
  linked: false,
  accountId: null,
  onlineId: null,
  lastSyncAt: null,
  configured: true,
  linkedGamesCount: 0,
  pendingCount: 0,
  ignoredCount: 0,
  serviceAuthError: null,
  serviceAuthFailingSince: null,
  ...overrides,
});

const pendingGame = (overrides: Partial<PsnPendingGame> = {}): PsnPendingGame =>
  ({
    id: 7,
    name: 'Astro Bot',
    category: 'SINGLEPLAYER',
    coverImageUrl: null,
    genres: [],
    titleId: 'PPSA01325_00',
    psnPlatform: 'PS5',
    psnPlaytimeMinutes: 150,
    lastPlayedAt: null,
    ...overrides,
  }) as PsnPendingGame;

const apiError = (status: number, message: string) => new HttpErrorResponse({ status, error: { message } });

describe('PsnStore', () => {
  function setup({
    psnStatus = status(),
    pending = [] as PsnPendingGame[],
    demo = false,
    runs = [] as Experience[],
    firstStatusFails = false,
  } = {}) {
    const psn = {
      getStatus: vi.fn(() => of(psnStatus)),
      getPending: vi.fn(() => of(pending)),
      getIgnored: vi.fn(() => of([])),
      link: vi.fn((): Observable<PsnStatus> => of(status({ linked: true, onlineId: 'Kratos_99' }))),
      sync: vi.fn((): Observable<PsnSyncResult> => of({} as PsnSyncResult)),
      unlink: vi.fn(() => of(undefined)),
      ignorePending: vi.fn(() => of(undefined)),
      confirmPending: vi.fn(),
      linkPending: vi.fn((): Observable<Game> => of({ id: 2, name: 'The Last of Us Parte I' } as Game)),
      linkIgnored: vi.fn(),
      unignore: vi.fn(() => of(undefined)),
    };
    if (firstStatusFails) {
      psn.getStatus.mockReturnValueOnce(throwError(() => apiError(500, 'BOOM')));
    }
    const launcher = { openNewRun: vi.fn(), openEditRun: vi.fn(), openEditRuns: vi.fn() };
    const toast = { success: vi.fn(), error: vi.fn(), show: vi.fn() };
    const blockWrite = vi.fn(() => demo);
    TestBed.configureTestingModule({
      providers: [
        PsnStore,
        provideRouter([]),
        provideTranslateService(),
        { provide: PsnService, useValue: psn },
        { provide: DemoModeService, useValue: { isDemo: signal(demo), blockWrite } },
        { provide: ExperienceService, useValue: { findAllByGame: vi.fn(() => of(runs)) } },
        { provide: RunFormLauncher, useValue: launcher },
        { provide: ToastService, useValue: toast },
      ],
    });
    const store = TestBed.inject(PsnStore);
    store.load();
    return { psn, launcher, toast, blockWrite, store };
  }

  afterEach(() => TestBed.resetTestingModule());

  describe('while IGDB fills the pending games', () => {
    const filling = (processed: number) =>
      status({ linked: true, pendingCount: 2, enrichment: { active: true, processed, total: 2 } });

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('refreshes the list until the fill is done, without bringing back a row ignored meanwhile', async () => {
      const { psn, store } = setup({
        psnStatus: filling(0),
        pending: [pendingGame({ id: 7 }), pendingGame({ id: 8, name: 'Gran Turismo 7' })],
      });
      expect(store.enrichmentCount()).toEqual({ processed: 0, total: 2 });

      await store.ignore(7);
      psn.getStatus.mockReturnValue(of(filling(1)));
      // Answer of a refresh sent before the ignore: game 7 is still in it.
      psn.getPending.mockReturnValue(of([pendingGame({ id: 7 }), pendingGame({ id: 8, name: 'Gran Turismo 7 (filled)' })]));
      vi.advanceTimersByTime(2500);
      expect(store.pending().map((g) => [g.id, g.name])).toEqual([[8, 'Gran Turismo 7 (filled)']]);

      psn.getStatus.mockReturnValue(of(status({ linked: true, enrichment: { active: false, processed: 0, total: 0 } })));
      vi.advanceTimersByTime(2500);
      const calls = psn.getPending.mock.calls.length;
      vi.advanceTimersByTime(10_000);

      expect(psn.getPending.mock.calls.length).toBe(calls);
      expect(store.enriching()).toBe(false);
    });

    it('an answer requested before a local ignore keeps the local counters', async () => {
      const { psn, store } = setup({
        psnStatus: filling(0),
        pending: [pendingGame({ id: 7 }), pendingGame({ id: 8 })],
      });
      const statusAnswer = new Subject<PsnStatus>();
      psn.getStatus.mockReturnValue(statusAnswer);
      vi.advanceTimersByTime(2500);

      await store.ignore(7);
      expect(store.status()?.pendingCount).toBe(1);
      statusAnswer.next(filling(1));
      statusAnswer.complete();

      expect(store.status()?.pendingCount).toBe(1);
      expect(store.status()?.ignoredCount).toBe(1);
      expect(store.status()?.enrichment).toEqual({ active: true, processed: 1, total: 2 });
    });

    it('when the cap is reached with the fill still running, asks the status again instead of hiding it', () => {
      const { psn, store } = setup({ psnStatus: filling(0) });
      const statusCalls = () => psn.getStatus.mock.calls.length;

      vi.advanceTimersByTime(3 * 60 * 1000);
      const afterCap = statusCalls();
      vi.advanceTimersByTime(2500);

      expect(store.status()?.enrichment?.active).toBe(true);
      expect(statusCalls()).toBeGreaterThan(afterCap);
    });

    it('does not poll when the API reports no fill', () => {
      const { psn } = setup({ psnStatus: status({ linked: true }) });
      const calls = psn.getPending.mock.calls.length;

      vi.advanceTimersByTime(10_000);

      expect(psn.getPending.mock.calls.length).toBe(calls);
    });
  });

  it('validates the online ID before linking with the trimmed value', () => {
    const { psn, store } = setup();

    store.onOnlineIdInput('a b');
    store.link();
    expect(psn.link).not.toHaveBeenCalled();
    expect(store.onlineIdInvalid()).toBe(true);

    store.onOnlineIdInput('  Kratos_99 ');
    expect(store.onlineIdInvalid()).toBe(false);
    store.link();
    expect(psn.link).toHaveBeenCalledWith('Kratos_99');
    expect(store.linked()).toBe(true);
    expect(store.accountName()).toBe('Kratos_99');
    expect(store.noticeKey()).toBe('psn.linked');
  });

  it('a private profile when linking asks for the privacy steps, not for an error', () => {
    const { psn, store } = setup();
    psn.link.mockReturnValue(throwError(() => apiError(422, 'PSN_PROFILE_PRIVATE')));

    store.onOnlineIdInput('Kratos_99');
    store.link();

    expect(store.linkPrivate()).toBe(true);
    expect(store.errorKey()).toBeNull();
  });

  it('maps link API errors to a translated message', () => {
    const { psn, store } = setup();
    psn.link.mockReturnValue(throwError(() => apiError(404, 'PSN_USER_NOT_FOUND')));

    store.onOnlineIdInput('Kratos_99');
    store.link();

    expect(store.errorKey()).toBe('psn.errors.userNotFound');
  });

  it('describes each pending game with its console and hours', () => {
    const { store } = setup({
      psnStatus: status({ linked: true, pendingCount: 1 }),
      pending: [pendingGame({ psnPlatform: 'PS4' })],
    });

    expect(store.pendingItems()).toEqual([expect.objectContaining({ source: 'psn', badge: 'PS4', hours: 2.5, metadataPending: false })]);
  });

  it('a game confirmed as ONLINE in run mode shows its page with an explanation instead of a run', () => {
    const { store, launcher, toast } = setup({ psnStatus: status({ linked: true, pendingCount: 1 }), pending: [pendingGame()] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    store.onConfirmed(store.pending()[0], { id: 7, name: 'Astro Bot', category: 'ONLINE' } as Game, 'run');

    expect(toast.show).toHaveBeenCalledWith('game.onlineNoRuns', 'info');
    expect(navigate).toHaveBeenCalledWith(['/games', 7]);
    expect(launcher.openNewRun).not.toHaveBeenCalled();
  });

  it('ignores a pending game and updates the counters', async () => {
    const { psn, store } = setup({ psnStatus: status({ linked: true, pendingCount: 1 }), pending: [pendingGame()] });

    expect(await store.ignore(7)).toBeNull();

    expect(psn.ignorePending).toHaveBeenCalledWith(7);
    expect(store.pending()).toEqual([]);
    expect(store.pendingTotal()).toBe(0);
    expect(store.ignoredTotal()).toBe(1);
  });

  it('a game that could not be ignored stays in the list and says why', async () => {
    const { psn, store } = setup({ psnStatus: status({ linked: true, pendingCount: 1 }), pending: [pendingGame()] });
    psn.ignorePending.mockReturnValue(throwError(() => apiError(409, 'SYNC_IN_PROGRESS')) as never);

    expect(await store.ignore(7)).toBe('psn.errors.syncInProgress');
    expect(store.pending()).toHaveLength(1);
    expect(store.pendingTotal()).toBe(1);
  });

  it('links a pending game to a library game', async () => {
    const { psn, toast, store } = setup({ psnStatus: status({ linked: true, pendingCount: 1 }), pending: [pendingGame()] });

    expect(await store.linkTo({ pendingGameId: 7 }, 2)).toBeNull();

    expect(psn.linkPending).toHaveBeenCalledWith(7, 2);
    expect(store.pending()).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith('sync.link.done');
    expect(psn.getStatus).toHaveBeenCalledTimes(2);
  });

  it('keeps the pending game and explains why when the library game already has a title of that console', async () => {
    const { psn, store } = setup({ psnStatus: status({ linked: true, pendingCount: 1 }), pending: [pendingGame()] });
    psn.linkPending.mockReturnValueOnce(throwError(() => apiError(409, 'Game already linked on this platform')));

    expect(await store.linkTo({ pendingGameId: 7 }, 2)).toBe('sync.link.errors.taken');
    expect(store.pending()).toHaveLength(1);
  });

  it('restores an ignored title', () => {
    const { psn, store, toast } = setup({ psnStatus: status({ linked: true, ignoredCount: 1 }) });
    store.ignored.set([{ id: 'PPSA1', name: 'Trial', badge: 'PS5' }]);

    store.unignore(store.ignored()[0]);

    expect(psn.unignore).toHaveBeenCalledWith('PPSA1');
    expect(store.ignored()).toEqual([]);
    expect(store.ignoredTotal()).toBe(0);
    expect(toast.success).toHaveBeenCalledWith('psn.unignored');
  });

  it('opens the PSN run after confirming a SINGLEPLAYER game, or a new run on its console', () => {
    const imported = { id: 3, runLabel: PSN_RUN_LABEL } as Experience;
    const { store, launcher } = setup({
      psnStatus: status({ linked: true, pendingCount: 2 }),
      pending: [pendingGame(), pendingGame({ id: 8, name: 'Hybrid', psnPlatform: 'PS4' })],
      runs: [imported, { id: 4, runLabel: 'Other' } as Experience],
    });

    store.onConfirmed(store.pending()[0], { id: 7, name: 'Astro Bot', category: 'SINGLEPLAYER' } as Game, 'run');
    expect(launcher.openEditRuns).toHaveBeenCalledWith([imported]);

    store.onConfirmed(store.pending()[0], { id: 8, name: 'Hybrid', category: 'HYBRID' } as Game, 'run');
    expect(launcher.openNewRun).toHaveBeenCalledWith(8, { platform: 'PS4' }, 'runForm.importedHoursHint.psn');
    expect(store.status()?.pendingCount).toBe(0);
  });

  it('opens every PSN run of a game linked on both consoles, one after another', () => {
    const ps4 = { id: 3, runLabel: PSN_RUN_LABEL, platform: 'PS4' } as Experience;
    const ps5 = { id: 5, runLabel: PSN_RUN_LABEL, platform: 'PS5' } as Experience;
    const { store, launcher } = setup({
      psnStatus: status({ linked: true, pendingCount: 1 }),
      pending: [pendingGame()],
      runs: [ps4, { id: 4, runLabel: 'Other' } as Experience, ps5],
    });

    store.onConfirmed(store.pending()[0], { id: 7, name: 'Astro Bot', category: 'SINGLEPLAYER' } as Game, 'run');

    expect(launcher.openEditRuns).toHaveBeenCalledWith([ps4, ps5]);
    expect(launcher.openNewRun).not.toHaveBeenCalled();
  });

  it('clears the status error after a later successful status load', () => {
    const { store } = setup({ psnStatus: status({ linked: true }), firstStatusFails: true });
    expect(store.errorKey()).toBe('psn.errors.generic');

    store.load();
    expect(store.errorKey()).toBeNull();
    expect(store.linked()).toBe(true);
  });

  it('demo: writes stop at the demo guard', async () => {
    const { psn, blockWrite, store } = setup({ demo: true, psnStatus: status({ linked: true }) });

    store.onOnlineIdInput('Kratos_99');
    store.link();
    await store.sync();
    store.unlink();

    expect(blockWrite).toHaveBeenCalledTimes(3);
    expect(psn.link).not.toHaveBeenCalled();
    expect(psn.sync).not.toHaveBeenCalled();
    expect(psn.unlink).not.toHaveBeenCalled();
  });
});
