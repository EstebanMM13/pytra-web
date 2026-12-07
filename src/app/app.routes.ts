import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes, UrlMatchResult, UrlSegment, UrlTree } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';

export function sagasMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments[0]?.path !== 'sagas' || segments.length > 2) {
    return null;
  }
  return segments.length === 2
    ? { consumed: segments, posParams: { id: segments[1] } }
    : { consumed: segments };
}

/** Matches `/years` and `/years/:year` (an invalid year is handled by the page itself). */
export function yearsMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments[0]?.path !== 'years' || segments.length > 2) {
    return null;
  }
  return segments.length === 2
    ? { consumed: segments, posParams: { year: segments[1] } }
    : { consumed: segments };
}

/** Matches `/steam` and any path below it (redirected to /sync). */
export function steamLegacyMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  return segments[0]?.path === 'steam' ? { consumed: segments } : null;
}

/**
 * Old per-year stats links (`?year=`): that year's page on `view`; without a year, `fallback`.
 */
function statsRedirect(view: 'activity' | 'detail', fallback: () => UrlTree): RedirectFunction {
  return ({ queryParams }) => {
    const year = String(queryParams['year'] ?? '');
    return /^\d{4}$/.test(year) ? inject(Router).createUrlTree(['/years', year], { queryParams: { view } }) : fallback();
  };
}

const stylePage = (): UrlTree => inject(Router).createUrlTree(['/stats/style']);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'verify-email',
    loadComponent: () =>
      import('./features/auth/verify-email/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'oauth-callback',
    loadComponent: () =>
      import('./features/auth/oauth-callback/oauth-callback').then((m) => m.OauthCallback),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    // `/sagas` and `/sagas/:id` share one route so the master-detail view is reused
    // (not recreated) when the selection changes.
    matcher: sagasMatcher,
    canActivate: [authGuard],
    loadComponent: () => import('./features/sagas/sagas').then((m) => m.Sagas),
  },
  {
    path: 'games',
    canActivate: [authGuard],
    loadComponent: () => import('./features/games/games').then((m) => m.Games),
  },
  {
    path: 'games/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/games/game-detail/game-detail').then((m) => m.GameDetail),
  },
  {
    path: 'games/:gameId/experiences/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/games/experience-detail/experience-detail').then((m) => m.ExperienceDetail),
  },
  {
    // `/years` and `/years/:year` share one route so the `/years` -> latest-year redirect (and
    // switching years) reuses the page instead of recreating it and refetching its data.
    matcher: yearsMatcher,
    canActivate: [authGuard],
    loadComponent: () => import('./features/years/years').then((m) => m.Years),
  },
  {
    // Stats summary. Its other tabs are the years (`/years`), the rankings (`/stats/games` and the
    // other `/stats/<ranking>` pages) and `/stats/style`.
    path: 'stats',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-hub').then((m) => m.StatsHub),
  },
  {
    path: 'stats/style',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-style').then((m) => m.StatsStyle),
  },
  {
    path: 'stats/sagas',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-sagas').then((m) => m.StatsSagas),
  },
  { path: 'stats/rankings', redirectTo: 'stats/games' },
  // Pages that became part of the years or the style tab.
  {
    path: 'stats/activity',
    redirectTo: statsRedirect('activity', () =>
      inject(Router).createUrlTree(['/years', new Date().getFullYear()], { queryParams: { view: 'activity' } }),
    ),
  },
  {
    path: 'stats/platforms',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-platforms').then((m) => m.StatsPlatforms),
  },
  {
    path: 'stats/studios',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-studios').then((m) => m.StatsStudios),
  },
  {
    // Studio detail: `?name=` is the developer as the studio stats group it (trimmed, any case).
    path: 'stats/studio',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-studio').then((m) => m.StatsStudio),
  },
  {
    path: 'stats/eras',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-eras').then((m) => m.StatsEras),
  },
  {
    path: 'stats/genres',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-genres').then((m) => m.StatsGenres),
  },
  {
    path: 'stats/habits',
    redirectTo: statsRedirect('detail', stylePage),
  },
  {
    path: 'stats/ratings',
    redirectTo: statsRedirect('detail', stylePage),
  },
  {
    path: 'stats/games',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-games').then((m) => m.StatsGames),
  },
  {
    // `/diary?date=yyyy-mm-dd` opens that day's editor (dashboard card, daily reminder).
    path: 'diary',
    canActivate: [authGuard],
    loadComponent: () => import('./features/diary/diary').then((m) => m.Diary),
  },
  {
    path: 'sync',
    canActivate: [authGuard],
    loadComponent: () => import('./features/sync/sync').then((m) => m.Sync),
  },
  {
    // Legacy Steam page (old links, bookmarks, an older API's link callback): `/steam` and anything
    // below it land on /sync with the same query params (linked / linkError) and fragment.
    matcher: steamLegacyMatcher,
    redirectTo: ({ queryParams, fragment }) =>
      inject(Router).createUrlTree(['/sync'], { queryParams, fragment: fragment ?? undefined }),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
  },
  { path: '**', redirectTo: 'dashboard' },
];
