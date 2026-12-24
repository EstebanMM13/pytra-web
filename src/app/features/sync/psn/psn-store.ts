import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { map } from 'rxjs';
import { Experience } from '../../../core/models/experience.model';
import { PsnPendingGame, PsnStatus } from '../../../core/models/psn.model';
import { PsnService } from '../../../core/services/psn.service';
import { formatRelativeTime } from '../../../shared/utils/relative-time';
import { PendingItem } from '../shared/pending-games.logic';
import { PlatformApi, PlatformStore } from '../shared/platform-store';
import {
  PSN_ERROR_KEYS,
  findPsnRuns,
  isProfilePrivate,
  isValidOnlineId,
  normalizeOnlineId,
  psnErrorKey,
  psnHours,
} from './psn.logic';

/** PlayStation on the Sync page. PSN has no OAuth: the user types their public online ID. */
@Injectable()
export class PsnStore extends PlatformStore<PsnStatus, PsnPendingGame> {
  readonly source = 'psn';
  readonly brand = 'playstation';
  readonly nameKey = 'sync.playstation';

  private readonly psnService = inject(PsnService);

  protected readonly errorKeys = PSN_ERROR_KEYS;
  protected readonly api: PlatformApi<PsnStatus, PsnPendingGame> = {
    getStatus: () => this.psnService.getStatus(),
    getPending: () => this.psnService.getPending(),
    getIgnored: () =>
      this.psnService
        .getIgnored()
        .pipe(map((titles) => titles.map((t) => ({ id: t.titleId, name: t.name, badge: t.platform })))),
    sync: () => this.psnService.sync(),
    unlink: () => this.psnService.unlink(),
    confirmPending: (gameId, request) => this.psnService.confirmPending(gameId, request),
    ignorePending: (gameId) => this.psnService.ignorePending(gameId),
    unignore: (id) => this.psnService.unignore(id),
    linkPending: (pendingGameId, gameId) => this.psnService.linkPending(pendingGameId, gameId),
    linkIgnored: (id, gameId) => this.psnService.linkIgnored(id, gameId),
  };

  readonly accountName = computed(() => this.status()?.onlineId?.trim() || null);
  readonly onlineId = signal('');
  /** The link form was submitted with an invalid online ID (checked before calling the API). */
  readonly onlineIdInvalid = signal(false);
  readonly linking = signal(false);
  /** PSN answered PROFILE_PRIVATE when linking: the privacy steps are shown prominently. */
  readonly linkPrivate = signal(false);
  readonly serviceAuthSince = computed(() =>
    formatRelativeTime(this.status()?.serviceAuthFailingSince, this.locale()),
  );

  onOnlineIdInput(value: string): void {
    this.onlineId.set(value);
    this.onlineIdInvalid.set(false);
  }

  link(): void {
    if (this.demoMode.blockWrite()) return;
    if (!isValidOnlineId(this.onlineId())) {
      this.onlineIdInvalid.set(true);
      return;
    }
    this.linking.set(true);
    this.clearMessages();
    this.linkPrivate.set(false);
    this.psnService.link(normalizeOnlineId(this.onlineId())).subscribe({
      next: (status) => {
        this.linking.set(false);
        this.status.set(status);
        this.onlineId.set('');
        this.noticeKey.set('psn.linked');
        this.loadPending();
        this.loadIgnored();
      },
      error: (err: HttpErrorResponse) => {
        this.linking.set(false);
        if (isProfilePrivate(err)) {
          this.linkPrivate.set(true);
          return;
        }
        this.errorKey.set(psnErrorKey(err, 'psn.errors.linkFailed'));
      },
    });
  }

  override sync(): Promise<void> {
    this.linkPrivate.set(false);
    return super.sync();
  }

  protected toItem(game: PsnPendingGame): PendingItem<PsnPendingGame> {
    return {
      source: 'psn',
      game,
      hours: psnHours(game.psnPlaytimeMinutes),
      lastPlayedAt: game.lastPlayedAt,
      metadataPending: !!game.metadataPending,
      badge: game.psnPlatform,
    };
  }

  protected errorKeyFor(err: HttpErrorResponse, fallback: string): string {
    return psnErrorKey(err, fallback);
  }

  protected runPlatform(game: PsnPendingGame): string {
    return game.psnPlatform ?? 'PS5';
  }

  protected importedRuns(runs: readonly Experience[]): Experience[] {
    return findPsnRuns(runs);
  }
}
