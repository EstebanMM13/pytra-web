import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthShell } from '../auth-shell';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, ReplaySubject, share, tap, throwError } from 'rxjs';
import { clearPkce, pendingPkceVerifier } from '../../../core/pkce';
import { AuthService } from '../../../core/services/auth.service';
import { NativeOAuthService } from '../../../core/services/native-oauth.service';
import { SteamService } from '../../../core/services/steam.service';
import { consumePostLoginRedirect } from '../../../shared/utils/post-login-redirect';

/** Error value the API sends when a Google sign-up is blocked by the invite allowlist. */
const REGISTRATION_CLOSED_ERROR = 'registration_closed';

/** Page that hosts the Steam link flow (the API sends `next=steam`). */
export const STEAM_LINK_ROUTE = '/sync';

/** `next` value the API sets on the callback of the Steam link flow. */
const STEAM_NEXT = 'steam';

/** `linkError` values of the Sync page (see `LINK_ERROR_KEYS`), by the API's error code. */
const STEAM_LINK_FAILED = 'steam_link_failed';
const LINK_ERRORS = new Map<string, string>([
  ['STEAM_ACCOUNT_ALREADY_LINKED', 'steam_account_already_linked'],
  ['SYNC_IN_PROGRESS', 'steam_sync_in_progress'],
]);

/**
 * Exchanges of one-time codes in this app session, replayed to later visits. The callback can be
 * reached twice for the same Google sign-in (re-navigation, deep link delivered again); a second
 * /exchange-code call fails because the code is consumed (it used to flash the error screen), and
 * a visit that just waited for the first one stayed on "processing" for good when that first
 * page was gone or had failed. Every visit now reacts to the one shared result.
 */
const exchanges = new Map<string, Observable<unknown>>();

function sharedExchange(code: string, exchange: () => Observable<unknown>): Observable<unknown> {
  let shared = exchanges.get(code);
  if (!shared) {
    shared = exchange().pipe(
      share({
        connector: () => new ReplaySubject(1),
        resetOnError: false,
        resetOnComplete: false,
        resetOnRefCountZero: false,
      }),
    );
    exchanges.set(code, shared);
  }
  return shared;
}

@Component({
  selector: 'app-oauth-callback',
  imports: [AuthShell, RouterLink, TranslatePipe],
  templateUrl: './oauth-callback.html',
})
export class OauthCallback {
  private readonly authService = inject(AuthService);
  private readonly steamService = inject(SteamService);
  private readonly nativeOAuth = inject(NativeOAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly failed = signal(false);
  readonly errorKey = signal('auth.oauthCallback.error');

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('next') === STEAM_NEXT) {
      this.finishSteamLink(params.get('linkCode'), params.get('error'));
    } else {
      this.finishLogin(params.get('code'), params.get('error'));
    }
  }

  private finishLogin(code: string | null, error: string | null): void {
    // Pending "resume after re-login" destination (e.g. account deletion); read once either way.
    const resume = consumePostLoginRedirect();

    if (!code || error) {
      if (error === REGISTRATION_CLOSED_ERROR) {
        this.errorKey.set('auth.errors.registrationClosed');
      }
      this.failed.set(true);
      return;
    }

    const land = () => {
      if (resume) {
        this.router.navigateByUrl(resume, { replaceUrl: true });
        return;
      }
      this.router.navigate(['/dashboard'], { queryParams: {}, replaceUrl: true });
    };

    // A duplicate visit for a code already in flight or exchanged replays that result.
    sharedExchange(code, () => this.exchange(code)).subscribe({
      next: land,
      // A rejected exchange while a session already exists is a duplicate, not a failed sign-in.
      error: () => (this.authService.isAuthenticated() ? land() : this.failed.set(true)),
    });
  }

  private exchange(code: string): Observable<unknown> {
    if (!this.nativeOAuth.isNative) return this.authService.exchangeCode({ code });
    // Any app can open the callback link: only a login this app started may sign in.
    const codeVerifier = pendingPkceVerifier();
    if (!codeVerifier) return throwError(() => new Error('No login in progress'));
    return this.authService.exchangeCode({ code, codeVerifier }).pipe(tap(() => clearPkce()));
  }

  /** The user already has a session, so the result is shown on the Sync page (a guest is sent to sign in). */
  private finishSteamLink(linkCode: string | null, error: string | null): void {
    const land = (queryParams: Record<string, string>) =>
      this.router.navigate([STEAM_LINK_ROUTE], { queryParams, replaceUrl: true });

    if (!linkCode || error || !this.authService.isAuthenticated()) {
      land({ linkError: error ?? STEAM_LINK_FAILED });
      return;
    }
    sharedExchange(`steam:${linkCode}`, () => this.steamService.completeLink(linkCode)).subscribe({
      next: () => land({ linked: '1' }),
      error: (err: HttpErrorResponse) => land({ linkError: LINK_ERRORS.get(err.error?.message) ?? STEAM_LINK_FAILED }),
    });
  }
}
