import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Game } from '../../core/models/game.model';
import { PsnPendingGame, PsnStatus, PsnSyncResult } from '../../core/models/psn.model';
import { SteamPendingGame, SteamStatus, SteamSyncResult } from '../../core/models/steam.model';
import { AccessTokenService } from '../../core/services/access-token.service';
import { DemoModeService } from '../../core/services/demo-mode.service';
import { ExperienceService } from '../../core/services/experience.service';
import { GameService } from '../../core/services/game.service';
import { GenreService } from '../../core/services/genre.service';
import { IgdbMetadataService } from '../../core/services/igdb-metadata.service';
import { NativeOAuthService } from '../../core/services/native-oauth.service';
import { PsnService } from '../../core/services/psn.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { SagaService } from '../../core/services/saga.service';
import { SteamService } from '../../core/services/steam.service';
import { UsageStatsService } from '../../core/services/usage-stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { Sync } from './sync';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const unlinked = { configured: true, linked: false, linkedGamesCount: 0, pendingCount: 0, ignoredCount: 0, lastSyncAt: null };
const steamLinked = (o: Partial<SteamStatus> = {}) =>
  ({ ...unlinked, linked: true, steamId: '76561198000000000', personaName: 'Gordon', linkedGamesCount: 5, ...o }) as SteamStatus;
const psnLinked = (o: Partial<PsnStatus> = {}) =>
  ({ ...unlinked, linked: true, onlineId: 'Kratos_99', linkedGamesCount: 3, serviceAuthError: null, ...o }) as PsnStatus;
const steamGame = (id: number, name: string, o: Partial<SteamPendingGame> = {}) =>
  ({ id, name, category: 'SINGLEPLAYER', genres: [], steamPlaytimeMinutes: 60, lastPlayedAt: null, ...o }) as unknown as SteamPendingGame;
const psnGame = (id: number, name: string, o: Partial<PsnPendingGame> = {}) =>
  ({ id, name, category: 'SINGLEPLAYER', genres: [], psnPlatform: 'PS5', psnPlaytimeMinutes: 30, lastPlayedAt: null, ...o }) as unknown as PsnPendingGame;
const result = (o: Partial<SteamSyncResult> = {}): SteamSyncResult => ({
  gamesScanned: 9,
  newGamesPending: 2,
  linkedExisting: 0,
  gamesUpdated: 1,
  ignored: 0,
  skipped: 0,
  errored: 0,
  profilePrivate: false,
  ...o,
});
const apiError = (status: number, message: string) => new HttpErrorResponse({ status, error: { message } });

describe('Sync', () => {
  async function open({
    demo = false,
    url = '/sync',
    steamStatus = unlinked as SteamStatus,
    psnStatus = unlinked as unknown as PsnStatus,
    steamPending = [] as SteamPendingGame[],
    psnPending = [] as PsnPendingGame[],
  } = {}) {
    const steam = {
      getStatus: vi.fn(() => of(steamStatus)),
      getPending: vi.fn(() => of(steamPending)),
      getIgnored: vi.fn(() => of(steamStatus.ignoredCount ? [{ appId: '10', name: 'Demo app', ignoredAt: '' }] : [])),
      requestConnectToken: vi.fn(() => of({ token: 't' })),
      buildLoginUrl: vi.fn((token: string) => `/login?state=${token}`),
      sync: vi.fn((): Observable<SteamSyncResult> => of(result())),
      unlink: vi.fn(() => of(undefined)),
      ignorePending: vi.fn((): Observable<void> => of(undefined)),
      unignore: vi.fn(() => of(undefined)),
      linkPending: vi.fn(() => of({ id: 2, name: 'Portal' } as Game)),
      linkIgnored: vi.fn(() => of({ id: 2, name: 'Portal' } as Game)),
      confirmPending: vi.fn(),
    };
    const psn = {
      getStatus: vi.fn(() => of(psnStatus)),
      getPending: vi.fn(() => of(psnPending)),
      getIgnored: vi.fn(() => of([])),
      link: vi.fn((): Observable<PsnStatus> => of(psnLinked())),
      sync: vi.fn((): Observable<PsnSyncResult> => of(result())),
      ignorePending: vi.fn((): Observable<void> => of(undefined)),
      linkPending: vi.fn(() => of({ id: 2, name: 'Portal' } as Game)),
      confirmPending: vi.fn((): Observable<Game> => of({ id: 7, name: 'Astro Bot', category: 'HYBRID' } as Game)),
    };
    const blockWrite = vi.fn(() => demo);
    const launcher = { openNewRun: vi.fn(), openEditRun: vi.fn(), openEditRuns: vi.fn() };
    const toast = { success: vi.fn(), error: vi.fn(), show: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sync', component: Sync }]),
        provideTranslateService(),
        { provide: SteamService, useValue: steam },
        { provide: PsnService, useValue: psn },
        { provide: DemoModeService, useValue: { isDemo: signal(demo), blockWrite } },
        { provide: ExperienceService, useValue: { findAllByGame: () => of([]) } },
        { provide: NativeOAuthService, useValue: { isNative: false, openExternalFlow: vi.fn(() => Promise.resolve()) } },
        { provide: RunFormLauncher, useValue: launcher },
        { provide: ToastService, useValue: toast },
        { provide: UsageStatsService, useValue: { isAvailable: () => Promise.resolve(false) } },
        { provide: AccessTokenService, useValue: { list: () => of([]) } },
        { provide: SagaService, useValue: { findAll: () => of([]) } },
        { provide: GenreService, useValue: { findAll: () => of([]) } },
        { provide: GameService, useValue: { create: vi.fn(), update: vi.fn(), findAll: () => of([]) } },
        { provide: IgdbMetadataService, useValue: { providers: () => of({ igdb: false }) } },
      ],
    });
    TestBed.overrideComponent(Sync, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create(url);
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement as HTMLElement;
    /** Lets the promise-based actions finish, then renders. */
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      harness.detectChanges();
    };
    return { steam, psn, blockWrite, launcher, toast, el, settle, page: harness.routeDebugElement!.componentInstance as Sync };
  }

  afterEach(() => TestBed.resetTestingModule());

  const card = (el: HTMLElement, brand: string) => el.querySelector(`[data-platform="${brand}"]`) as HTMLElement;
  const rows = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[data-pending-game]')];
  const click = (el: ParentNode, selector: string) => (el.querySelector(selector) as HTMLElement).click();
  const button = (el: ParentNode, key: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(key)) as HTMLButtonElement;

  it('without accounts offers to link each one and shows no list nor "Sync all"', async () => {
    const { el } = await open();

    expect(el.querySelector('h1')?.textContent).toContain('sync.title');
    expect(card(el, 'steam').textContent).toContain('steam.notLinkedPill');
    expect(card(el, 'steam').textContent).toContain('steam.connect');
    expect(card(el, 'steam').textContent).toContain('steam.publicNote');
    expect(card(el, 'playstation').querySelector('#psn-online-id')).not.toBeNull();
    expect(card(el, 'playstation').textContent).toContain('psn.publicNote');
    expect(el.querySelector('app-pending-games')).toBeNull();
    expect(el.querySelector('[data-sync-all]')).toBeNull();
  });

  it('reads the Steam link callback params and drops them from the URL', async () => {
    const { el } = await open({ url: '/sync?linked=1' });

    expect(card(el, 'steam').querySelector('[data-notice]')?.textContent).toContain('steam.linked');
    expect(TestBed.inject(Router).url).toBe('/sync');
  });

  it('shows a failed Steam link in its card', async () => {
    const { el } = await open({ url: '/sync?linkError=steam_account_already_linked' });
    expect(card(el, 'steam').querySelector('[role="alert"]')?.textContent).toContain('steam.errors.alreadyLinked');
  });

  it('keeps demo gating: connecting and syncing stop at the demo guard', async () => {
    const { el, steam, psn, blockWrite, settle } = await open({ demo: true, psnStatus: psnLinked() });

    click(el, '[data-connect]');
    click(el, '[data-sync-all]');
    await settle();

    expect(blockWrite).toHaveBeenCalledTimes(2);
    expect(steam.requestConnectToken).not.toHaveBeenCalled();
    expect(psn.sync).not.toHaveBeenCalled();
  });

  it('a server without PSN says so and disables linking', async () => {
    const { el } = await open({ psnStatus: { ...unlinked, configured: false } as unknown as PsnStatus });
    const psnCard = card(el, 'playstation');

    expect(psnCard.textContent).toContain('psn.notConfigured');
    expect(psnCard.querySelector<HTMLInputElement>('#psn-online-id')!.disabled).toBe(true);
    expect(button(psnCard, 'psn.link').disabled).toBe(true);
  });

  it('warns admins when the PSN service account is rejected', async () => {
    const { el } = await open({ psnStatus: psnLinked({ serviceAuthError: 'PSN_SERVICE_AUTH_FAILED' }) });
    expect(card(el, 'playstation').textContent).toContain('psn.serviceAuthFailed');
  });

  describe('sync all', () => {
    const both = { steamStatus: steamLinked(), psnStatus: psnLinked() };

    it('syncs the accounts one after another, never at once', async () => {
      const { el, steam, psn, settle } = await open(both);
      const steamAnswer = new Subject<SteamSyncResult>();
      steam.sync.mockReturnValue(steamAnswer);

      click(el, '[data-sync-all]');
      await settle();
      expect(steam.sync).toHaveBeenCalledTimes(1);
      expect(psn.sync).not.toHaveBeenCalled();
      expect(card(el, 'steam').textContent).toContain('sync.account.syncing');
      expect(card(el, 'playstation').textContent).toContain('sync.account.queued');

      steamAnswer.next(result());
      steamAnswer.complete();
      await settle();
      expect(psn.sync).toHaveBeenCalledTimes(1);
      expect(card(el, 'steam').textContent).toContain('sync.result.new');
      expect(card(el, 'playstation').textContent).toContain('sync.result.new');
    });

    it('goes on after a failure and shows the error in its own account', async () => {
      const { el, steam, psn, settle } = await open(both);
      steam.sync.mockReturnValue(throwError(() => apiError(503, 'STEAM_UNAVAILABLE')));

      click(el, '[data-sync-all]');
      await settle();

      expect(psn.sync).toHaveBeenCalledTimes(1);
      expect(card(el, 'steam').querySelector('[role="alert"]')?.textContent).toContain('steam.errors.unavailable');
      expect(card(el, 'playstation').querySelector('[role="alert"]')).toBeNull();
    });

    it('leaves out the accounts that cannot sync', async () => {
      const { el, steam, psn, settle } = await open({ ...both, steamStatus: steamLinked({ configured: false }) });

      click(el, '[data-sync-all]');
      await settle();

      expect(steam.sync).not.toHaveBeenCalled();
      expect(psn.sync).toHaveBeenCalledTimes(1);
    });
  });

  it('a private profile shows its steps with a retry instead of the figures', async () => {
    const { el, psn, settle } = await open({ psnStatus: psnLinked() });
    psn.sync.mockReturnValue(of(result({ profilePrivate: true })));

    click(card(el, 'playstation'), '[data-sync]');
    await settle();
    expect(card(el, 'playstation').textContent).toContain('psn.private.step1');
    expect(card(el, 'playstation').querySelector('app-sync-result')).toBeNull();

    psn.sync.mockReturnValue(of(result()));
    click(card(el, 'playstation'), '[data-privacy-retry]');
    await settle();
    expect(psn.sync).toHaveBeenCalledTimes(2);
    expect(card(el, 'playstation').textContent).not.toContain('psn.private.step1');
  });

  it('shows the privacy steps when linking a private PSN profile', async () => {
    const { el, psn, settle } = await open();
    psn.link.mockReturnValue(throwError(() => apiError(422, 'PSN_PROFILE_PRIVATE')));
    const input = el.querySelector<HTMLInputElement>('#psn-online-id')!;
    input.value = 'Kratos_99';
    input.dispatchEvent(new Event('input'));

    el.querySelector('app-psn-link-form form')!.dispatchEvent(new Event('submit'));
    await settle();

    expect(card(el, 'playstation').querySelector('[data-privacy-help]')).not.toBeNull();
    click(card(el, 'playstation'), '[data-privacy-retry]');
    expect(psn.link).toHaveBeenCalledTimes(2);
  });

  it('asks before unlinking an account', async () => {
    const { el, steam, settle } = await open({ steamStatus: steamLinked() });

    click(card(el, 'steam'), '[data-menu-trigger]');
    await settle();
    click(document.body, '[role="menuitem"][data-action="unlink"]');
    await settle();
    expect(steam.unlink).not.toHaveBeenCalled();

    button(card(el, 'steam'), 'steam.unlinkYes').click();
    expect(steam.unlink).toHaveBeenCalledTimes(1);
  });

  it('restores and links ignored games from their sheet', async () => {
    const { el, steam, page, settle } = await open({ steamStatus: steamLinked({ ignoredCount: 1 }) });

    click(card(el, 'steam'), '[data-menu-trigger]');
    await settle();
    click(document.body, '[role="menuitem"][data-action="ignored"]');
    await settle();
    expect(document.body.querySelector('[data-ignored-title]')?.textContent).toContain('Demo app');

    click(document.body, '[data-link-ignored]');
    await settle();
    expect(document.body.querySelector('app-link-game-dialog')).not.toBeNull();
    await page.linkTo(2);
    await settle();
    expect(steam.linkIgnored).toHaveBeenCalledWith('10', 2);
    expect(document.body.querySelector('app-link-game-dialog')).toBeNull();
    expect(document.body.querySelector('[data-ignored-title]')).toBeNull();
  });

  describe('games to review', () => {
    const both = {
      steamStatus: steamLinked({ pendingCount: 2 }),
      psnStatus: psnLinked({ pendingCount: 1 }),
      steamPending: [steamGame(1, 'Portal'), steamGame(2, 'Half-Life')],
      psnPending: [psnGame(7, 'Astro Bot', { category: 'HYBRID', psnPlatform: 'PS4' })],
    };

    it('puts both platforms in one list', async () => {
      const { el } = await open(both);

      expect(el.querySelectorAll('app-pending-games')).toHaveLength(1);
      expect(rows(el)).toHaveLength(3);
      expect(el.querySelector('[data-pending-total]')?.textContent).toBe('3');
    });

    it('ignores the selected games one by one; a failed one stays in the list and is reported', async () => {
      const { el, steam, psn, toast, settle } = await open(both);
      steam.ignorePending.mockImplementation(((id: number) =>
        id === 1 ? throwError(() => apiError(500, 'BOOM')) : of(undefined)) as never);

      click(el, '[data-select-mode]');
      await settle();
      for (const box of el.querySelectorAll<HTMLInputElement>('[data-pending-game] input')) box.click();
      await settle();
      click(el, '[data-ignore-selected]');
      await settle();

      expect(steam.ignorePending).toHaveBeenCalledTimes(2);
      expect(psn.ignorePending).toHaveBeenCalledWith(7);
      expect(rows(el).map((row) => row.textContent)).toEqual([expect.stringContaining('Portal')]);
      expect(rows(el)[0].querySelector('input')!.checked).toBe(true);
      expect(toast.error).toHaveBeenCalledWith('sync.pending.ignoreFailed');
    });

    it('demo: ignoring stops at the demo guard', async () => {
      const { steam, page, blockWrite } = await open({ ...both, demo: true });
      await page.ignore([{ source: 'steam', game: both.steamPending[0], hours: 1, lastPlayedAt: null, badge: null, metadataPending: false }]);

      expect(blockWrite).toHaveBeenCalled();
      expect(steam.ignorePending).not.toHaveBeenCalled();
    });

    it('links a pending game to a library game, and keeps the dialog open when it fails', async () => {
      const { el, psn, page, settle } = await open(both);
      psn.linkPending.mockReturnValueOnce(throwError(() => apiError(409, 'taken')) as never);

      click(rows(el).find((row) => row.textContent?.includes('Astro Bot'))!, '[data-link-game]');
      await settle();
      await page.linkTo(2);
      await settle();
      expect(document.body.textContent).toContain('sync.link.errors.taken');

      await page.linkTo(2);
      await settle();
      expect(page.linkTarget()).toBeNull();
      expect(rows(el)).toHaveLength(2);
    });

    it('confirming in the review dialog in run mode opens the run on the platform of the game', async () => {
      const { el, psn, page, launcher, settle } = await open(both);

      click(rows(el).find((row) => row.textContent?.includes('Astro Bot'))!, '[data-create-run]');
      await settle();
      // The dialog's modal sheet moves itself to <body>.
      document.body.querySelector('app-modal-sheet form')!.dispatchEvent(new Event('submit'));
      await settle();

      expect(psn.confirmPending).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'Astro Bot', category: 'HYBRID' }));
      expect(launcher.openNewRun).toHaveBeenCalledWith(7, { platform: 'PS4' }, 'runForm.importedHoursHint.psn');
      expect(page.confirmTarget()).toBeNull();
      expect(rows(el)).toHaveLength(2);
    });

    it('with nothing left says so, with the time of the latest sync', async () => {
      const { el } = await open({ psnStatus: psnLinked({ lastSyncAt: new Date().toISOString() }) });

      expect(el.querySelector('[data-pending-empty]')?.textContent).toContain('sync.pending.empty');
      expect(el.querySelector('[data-pending-empty]')?.textContent).toContain('sync.pending.upToDate');
    });
  });
});
