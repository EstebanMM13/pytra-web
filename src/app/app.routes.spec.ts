import { Component } from '@angular/core';
import { of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes, steamLegacyMatcher } from './app.routes';
import { StatsService } from './core/services/stats.service';
import { StatsYearsRedirect } from './features/stats/stats-years-redirect';
import { collectionKindGuard } from './features/stats/stats-collection-kinds';

@Component({ template: 'sync' })
class SyncStub {}

describe('legacy /steam route', () => {
  async function navigate(url: string): Promise<string> {
    const legacy = routes.find((route) => route.matcher === steamLegacyMatcher);
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'sync', component: SyncStub }, legacy!])],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('redirects /steam to /sync', async () => {
    expect(await navigate('/steam')).toBe('/sync');
  });

  it('keeps the link-flow query params and the fragment', async () => {
    expect(await navigate('/steam?linked=1#pending')).toBe('/sync?linked=1#pending');
    TestBed.resetTestingModule();
    expect(await navigate('/steam?linkError=steam_already_linked')).toBe('/sync?linkError=steam_already_linked');
  });

  it('also redirects any path below /steam', async () => {
    expect(await navigate('/steam/callback?linked=1')).toBe('/sync?linked=1');
  });
});

describe('old stats links', () => {
  async function navigate(url: string): Promise<string> {
    const moved = [
      'stats/rankings',
      'stats/style',
      'stats/activity',
      'stats/ratings',
      'stats/sagas',
      'stats/genres',
      'stats/platforms',
      'stats/studios',
      'stats/eras',
      'stats/collection',
    ];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          ...routes.filter((route) => moved.includes(route.path ?? '')),
          ...['stats/games', 'stats/habits', 'stats/collection/:kind'].map((path) => ({ path, component: SyncStub })),
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  afterEach(() => TestBed.resetTestingModule());

  for (const [from, to] of [
    ['/stats/rankings', '/stats/games'],
    ['/stats/style', '/stats/habits'],
    ['/stats/style?year=2024', '/stats/habits?year=2024'],
    ['/stats/activity', '/stats/habits#activity'],
    ['/stats/activity?year=2024', '/stats/habits?year=2024#activity'],
    ['/stats/ratings?year=2023', '/stats/habits?year=2023#ratings'],
    ['/stats/sagas', '/stats/collection/sagas'],
    ['/stats/genres', '/stats/collection/genres'],
    ['/stats/platforms?year=2025', '/stats/collection/platforms?year=2025'],
    ['/stats/studios?by=publisher', '/stats/collection/studios?by=publisher'],
    ['/stats/eras', '/stats/collection/eras'],
    ['/stats/collection', '/stats/collection/sagas'],
  ]) {
    it(`sends ${from} to ${to}`, async () => {
      expect(await navigate(from)).toBe(to);
    });
  }
});

describe('/stats/collection/:kind', () => {
  async function navigate(url: string): Promise<string> {
    const collection = routes.find((route) => route.path === 'stats/collection/:kind')!;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: collection.path, canActivate: [collectionKindGuard], component: SyncStub }]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('opens a known section', async () => {
    expect(await navigate('/stats/collection/eras?year=2024')).toBe('/stats/collection/eras?year=2024');
  });

  it('sends an unknown section to the sagas, keeping the period', async () => {
    expect(await navigate('/stats/collection/nope?year=2024')).toBe('/stats/collection/sagas?year=2024');
  });
});

describe('old /years links', () => {
  async function navigate(url: string, years: number[] = [2026, 2025]): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          ...routes.filter((route) => route.path === 'years/:year'),
          { path: 'years', component: StatsYearsRedirect },
          ...['stats', 'stats/games', 'stats/habits'].map((path) => ({ path, component: SyncStub })),
        ]),
        { provide: StatsService, useValue: { getByYear: () => of([]), getYears: () => of(years) } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  afterEach(() => TestBed.resetTestingModule());

  for (const [from, to] of [
    ['/years/2024', '/stats?year=2024'],
    ['/years/2024?view=best', '/stats?year=2024'],
    ['/years/2024?view=activity', '/stats/habits?year=2024#activity'],
    ['/years/2024?view=detail', '/stats/games?year=2024'],
    ['/years/nope', '/stats'],
  ]) {
    it(`sends ${from} to ${to}`, async () => {
      expect(await navigate(from)).toBe(to);
    });
  }

  it('sends /years to the most recent year with data, or to all time without any', async () => {
    expect(await navigate('/years')).toBe('/stats?year=2026');
    TestBed.resetTestingModule();
    expect(await navigate('/years', [])).toBe('/stats');
  });
});

describe('old /profile links', () => {
  async function navigate(url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          ...routes.filter((route) => route.path === 'profile'),
          { path: 'settings', component: SyncStub },
          { path: 'achievements', component: SyncStub },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  afterEach(() => TestBed.resetTestingModule());

  for (const [from, to] of [
    ['/profile', '/settings'],
    // The way back from Google to delete an account.
    ['/profile?delete=1', '/settings?delete=1'],
    ['/profile?section=achievements', '/achievements'],
    ['/profile?section=achievements&from=home', '/achievements?from=home'],
    ['/profile?section=data#x', '/settings?section=data#x'],
  ]) {
    it(`sends ${from} to ${to}`, async () => {
      expect(await navigate(from)).toBe(to);
    });
  }
});
