import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { Experience } from '../../../core/models/experience.model';
import { SteamPendingGame, SteamStatus } from '../../../core/models/steam.model';
import { NativeOAuthService } from '../../../core/services/native-oauth.service';
import { SteamService } from '../../../core/services/steam.service';
import { PendingItem } from '../shared/pending-games.logic';
import { PlatformApi, PlatformStore } from '../shared/platform-store';
import { apiCode, lookup } from '../sync.logic';
import { LINK_ERROR_KEYS, SYNC_ERROR_KEYS, findSteamRuns, maskSteamId, steamHours } from './steam.logic';

/** Steam on the Sync page: linked through Steam's own sign-in page, which comes back to /sync. */
@Injectable()
export class SteamStore extends PlatformStore<SteamStatus, SteamPendingGame> {
  readonly source = 'steam';
  readonly brand = 'steam';
  readonly nameKey = 'steam.title';

  private readonly steamService = inject(SteamService);
  private readonly nativeOAuth = inject(NativeOAuthService);
  private readonly route = inject(ActivatedRoute);

  protected readonly errorKeys = SYNC_ERROR_KEYS;
  protected readonly api: PlatformApi<SteamStatus, SteamPendingGame> = {
    getStatus: () => this.steamService.getStatus(),
    getPending: () => this.steamService.getPending(),
    getIgnored: () =>
      this.steamService.getIgnored().pipe(map((apps) => apps.map((app) => ({ id: app.appId, name: app.name, badge: null })))),
    sync: () => this.steamService.sync(),
    unlink: () => this.steamService.unlink(),
    confirmPending: (gameId, request) => this.steamService.confirmPending(gameId, request),
    ignorePending: (gameId) => this.steamService.ignorePending(gameId),
    unignore: (id) => this.steamService.unignore(id),
    linkPending: (pendingGameId, gameId) => this.steamService.linkPending(pendingGameId, gameId),
    linkIgnored: (id, gameId) => this.steamService.linkIgnored(id, gameId),
  };

  readonly accountName = computed(() => this.status()?.personaName?.trim() || maskSteamId(this.status()?.steamId) || null);
  readonly connecting = signal(false);

  override load(): void {
    this.readCallbackParams();
    super.load();
  }

  connect(): void {
    if (this.demoMode.blockWrite()) return;
    this.connecting.set(true);
    this.errorKey.set(null);
    this.steamService.requestConnectToken().subscribe({
      next: ({ token }) => {
        this.nativeOAuth.openExternalFlow(this.steamService.buildLoginUrl(token)).finally(() => {
          // On native the app stays alive behind the Custom Tab; let the user retry.
          if (this.nativeOAuth.isNative) this.connecting.set(false);
        });
      },
      error: () => {
        this.connecting.set(false);
        this.errorKey.set('steam.errors.connectFailed');
      },
    });
  }

  protected toItem(game: SteamPendingGame): PendingItem<SteamPendingGame> {
    return {
      source: 'steam',
      game,
      hours: steamHours(game.steamPlaytimeMinutes),
      lastPlayedAt: game.lastPlayedAt,
      metadataPending: !!game.metadataPending,
      badge: null,
    };
  }

  protected errorKeyFor(err: HttpErrorResponse, fallback: string): string {
    return lookup(SYNC_ERROR_KEYS, apiCode(err)) ?? fallback;
  }

  protected runPlatform(): string {
    return 'PC';
  }

  protected importedRuns(runs: readonly Experience[]): Experience[] {
    return findSteamRuns(runs);
  }

  private readCallbackParams(): void {
    const params = this.route.snapshot.queryParamMap;
    const linkError = params.get('linkError');
    const linked = params.get('linked');
    if (linkError) {
      this.errorKey.set(lookup(LINK_ERROR_KEYS, linkError) ?? 'steam.errors.linkFailed');
    } else if (linked) {
      this.noticeKey.set('steam.linked');
    }
    if (linkError || linked) {
      // Drop the one-shot params so a reload doesn't show the message again.
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    }
  }
}
