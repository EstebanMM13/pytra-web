import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes, UrlMatchResult, UrlSegment } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { COLLECTION_KINDS, collectionKindGuard } from './features/stats/stats-collection-kinds';

export function sagasMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments[0]?.path !== 'sagas' || segments.length > 2) {
    return null;
  }
  return segments.length === 2
    ? { consumed: segments, posParams: { id: segments[1] } }
    : { consumed: segments };
}

/** Matches `/steam` and any path below it (redirected to /sync). */
export function steamLegacyMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  return segments[0]?.path === 'steam' ? { consumed: segments } : null;
}

/**
 * A moved stats page: `path` with the same query params (the period, a section's own ones) and
 * fragment, or `fragment` when given.
 */
function statsMoved(path: string, fragment?: string): RedirectFunction {
  return ({ queryParams, fragment: current }) =>
    inject(Router).createUrlTree([path], { queryParams, fragment: fragment ?? current ?? undefined });
}


/**
 * Old year page links (`/years/:year?view=`): the year's summary, its habits' activity or its games,
 * with the other query params. A year that is not a number lands on the all-time summary.
 */
const yearRedirect: RedirectFunction = ({ params, queryParams }) => {
  const router = inject(Router);
  const { view, ...rest } = queryParams;
  const year = /^\d{4}$/.test(String(params['year'])) ? String(params['year']) : null;
  if (year === null) return router.createUrlTree(['/stats'], { queryParams: rest });
  const withYear = { ...rest, year };
  if (view === 'activity') return router.createUrlTree(['/stats/habits'], { queryParams: withYear, fragment: 'activity' });
  if (view === 'detail') return router.createUrlTree(['/stats/games'], { queryParams: withYear });
  return router.createUrlTree(['/stats'], { queryParams: withYear });
};

/**
 * The old profile page: `?section=achievements` is now the achievements page, anything else the
 * settings, with the same query params (`?delete=1` reopens the account deletion) and fragment.
 */
const profileRedirect: RedirectFunction = ({ queryParams, fragment }) => {
  const { section, ...rest } = queryParams;
  return section === 'achievements'
    ? inject(Router).createUrlTree(['/achievements'], { queryParams: rest })
    : inject(Router).createUrlTree(['/settings'], { queryParams, fragment: fragment ?? undefined });
};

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
    // `/sagas` and `/sagas/:id` share one route so the view is reused (not recreated)
    // when a saga is opened or closed.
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
    // The old years tab: its parts are now the summary, the games and the habits of a year.
    path: 'years',
    pathMatch: 'full',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-years-redirect').then((m) => m.StatsYearsRedirect),
  },
  { path: 'years/:year', redirectTo: yearRedirect },
  {
    // Stats area: the period is `?year=` on every page (none: all time); the tabs are the summary,
    // the games, the collection (`/stats/collection/<kind>`) and the habits.
    path: 'stats',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-hub').then((m) => m.StatsHub),
  },
  {
    path: 'stats/games',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-games').then((m) => m.StatsGames),
  },
  { path: 'stats/collection', pathMatch: 'full', redirectTo: statsMoved('/stats/collection/sagas') },
  {
    path: 'stats/collection/:kind',
    canActivate: [authGuard, collectionKindGuard],
    loadComponent: () => import('./features/stats/stats-collection').then((m) => m.StatsCollection),
  },
  {
    path: 'stats/habits',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-habits-page').then((m) => m.StatsHabitsPage),
  },
  {
    // Studio detail: `?name=` is the developer as the studio stats group it (trimmed, any case).
    path: 'stats/studio',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-studio').then((m) => m.StatsStudio),
  },
  // Old stats pages, now a tab or a section of one.
  { path: 'stats/rankings', redirectTo: statsMoved('/stats/games') },
  { path: 'stats/style', redirectTo: statsMoved('/stats/habits') },
  { path: 'stats/activity', redirectTo: statsMoved('/stats/habits', 'activity') },
  { path: 'stats/ratings', redirectTo: statsMoved('/stats/habits', 'ratings') },
  // The old ranking pages (`/stats/<kind>`), now sections of the collection tab.
  ...COLLECTION_KINDS.map((kind) => ({ path: `stats/${kind}`, redirectTo: statsMoved(`/stats/collection/${kind}`) })),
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
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
  },
  {
    path: 'achievements',
    canActivate: [authGuard],
    loadComponent: () => import('./features/achievements/achievements-page').then((m) => m.AchievementsPage),
  },
  { path: 'profile', redirectTo: profileRedirect },
  { path: '**', redirectTo: 'dashboard' },
];
