import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, provideRouter, withViewTransitions } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { PlayFacts } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { Game } from '../../core/models/game.model';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { GameService } from '../../core/services/game.service';
import { PsnService } from '../../core/services/psn.service';
import { StatsService } from '../../core/services/stats.service';
import { SteamService } from '../../core/services/steam.service';
import { VIEW_TRANSITION_OPTIONS } from '../../core/view-transitions';
import { Navbar } from '../../shared/navbar/navbar';
import { Games } from './games';
import { resetCoverTransition } from '../../shared/utils/cover-transition';
import { formatHours } from '../../shared/pipes/hours.pipe';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

function game(id: number, genres: { id: number; name: string }[], developer: string): Game {
  return {
    id,
    name: `Game ${id}`,
    developer,
    publisher: null,
    releaseDate: '2020-01-01',
    category: 'SINGLEPLAYER',
    sagaId: null,
    sagaName: null,
    coverImageUrl: null,
    reviewStatus: 'CONFIRMED',
    genres,
    updatedAt: '2026-01-01T00:00:00',
  };
}

const ACTION = { id: 10, name: 'Action' };
const RPG = { id: 20, name: 'RPG' };
const PUZZLE = { id: 30, name: 'Puzzle' };

const GAMES = [
  {
    ...game(1, [ACTION, RPG, PUZZLE], 'Capcom'),
    hasPlatinum: true,
    bestRating: 9.5,
    averageRating: 8,
    platformRefs: [{ id: 1, name: 'PS5', color: null }],
  },
  {
    ...game(2, [ACTION, RPG], 'FromSoftware'),
    hasPlatinum: true,
    hasFullCompletion: true,
    platformRefs: [{ id: 1, name: 'PS5', color: null }, { id: 2, name: 'PS4', color: null }],
  },
  { ...game(3, [ACTION], 'Nintendo'), hasFullCompletion: true },
  game(4, [{ id: 40, name: 'Shooter' }], 'Valve'),
];

/** Run facts: game 1 finished in 2024 (10 days, 20 h) on platform 1; game 2 played in 2023; game 3 online in 2024. */
const PLAY_FACTS: PlayFacts = {
  runs: [
    { experienceId: 1, gameId: 1, platformId: 1, year: 2024, status: 'COMPLETADO' as const, hours: 20, daysToFinish: 10 },
    { experienceId: 2, gameId: 2, platformId: 2, year: 2023, status: 'ABANDONADO' as const, hours: 3, daysToFinish: null },
  ],
  onlineYears: [{ gameId: 3, year: 2024, platformIds: [] }],
};

/** Steam and PSN with nothing pending (the library only reads their pending lists for the banner). */
const NO_PENDING = [
  { provide: SteamService, useValue: { getPending: () => of([]) } },
  { provide: PsnService, useValue: { getPending: () => of([]) } },
];

interface FakeTransition {
  skipped: boolean;
}

type DocumentWithTransitions = { startViewTransition?: unknown };

describe('Games library filters', () => {
  let transitions: FakeTransition[];
  let original: unknown;

  beforeEach(() => {
    // jsdom has no View Transitions API: record each transition the router starts.
    transitions = [];
    const doc = document as unknown as DocumentWithTransitions;
    original = doc.startViewTransition;
    doc.startViewTransition = (update: () => Promise<void>) => {
      const transition = {
        skipped: false,
        skipTransition: () => (transition.skipped = true),
        updateCallbackDone: Promise.resolve(),
        ready: Promise.resolve(),
        finished: Promise.resolve(),
      };
      transitions.push(transition);
      queueMicrotask(() => void update());
      return transition;
    };
  });

  afterEach(() => {
    (document as unknown as DocumentWithTransitions).startViewTransition = original;
  });

  const getPlayFacts = vi.fn(() => of(PLAY_FACTS));
  let saved$: Subject<unknown>;

  async function setup() {
    getPlayFacts.mockReset();
    getPlayFacts.mockImplementation(() => of(PLAY_FACTS));
    saved$ = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }], withViewTransitions(VIEW_TRANSITION_OPTIONS)),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(GAMES) } },
        { provide: StatsService, useValue: { getYears: () => of([2024, 2023]), getPlayFacts } },
        { provide: RunFormLauncher, useValue: { saved$ } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create('/games');
    const router = TestBed.inject(Router);
    const navigations: string[] = [];
    router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) navigations.push(e.urlAfterRedirects);
    });
    const el = harness.routeNativeElement!;
    el.querySelector<HTMLButtonElement>('app-library-filters button[aria-haspopup="dialog"]')!.click();
    await harness.fixture.whenStable();

    const section = (id: string) => el.querySelector(`#${id}`)!.closest('section')!;
    /** Opens the section's combobox and clicks the option, like a mouse user. */
    async function pick(sectionId: string, label: string): Promise<void> {
      const input = section(sectionId).querySelector<HTMLInputElement>('input[role="combobox"]')!;
      input.focus();
      input.click();
      await harness.fixture.whenStable();
      const option = [...section(sectionId).querySelectorAll<HTMLElement>('[role="option"]')].find(
        (o) => o.textContent?.trim() === label,
      )!;
      option.click();
      await harness.fixture.whenStable();
    }
    const chips = (sectionId: string) =>
      [...section(sectionId).querySelectorAll('[data-combobox-chip]')].map((c) => c.textContent?.trim());
    const listed = () => [...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href')))];
    return { harness, router, navigations, el, pick, chips, listed };
  }

  it('shows whole game names on posters: they wrap instead of being cut on narrow phones', async () => {
    const { el } = await setup();
    const titles = [...el.querySelectorAll('[data-poster-title]')];
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) {
      expect(title.classList).not.toContain('line-clamp-2');
      expect(title.classList).not.toContain('truncate');
      expect(title.classList).toContain('wrap-break-word');
    }
  });

  it('marks platinum posters with the platinum icon, not an emoji', async () => {
    const { el } = await setup();
    const badges = [...el.querySelectorAll('[data-poster-platinum]')];
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) {
      expect(badge.querySelector('svg')).not.toBeNull();
      expect(badge.textContent).not.toContain('🏆');
      expect(badge.getAttribute('aria-label')).toBe('library.platinum');
    }
  });

  it("shows the game's average rating on its poster, not its best run", async () => {
    const { el } = await setup();
    // Best run 9.5, average 8: the poster shows 8.
    expect(el.querySelector('a[href="/games/1"] [data-poster-rating]')!.textContent!.trim()).toMatch(/^8([,.]0+)?$/);
  });

  it('marks 100% posters next to the platinum one, the 100% first', async () => {
    const { el } = await setup();
    const badges = (id: number) => {
      const poster = el.querySelector(`a[href="/games/${id}"]`)!;
      return [...poster.querySelectorAll('[data-poster-badges] > [data-poster-platinum], [data-poster-badges] > [data-poster-full-completion]')]
        .map((b) => (b.hasAttribute('data-poster-platinum') ? 'platinum' : '100%'));
    };
    expect(badges(1)).toEqual(['platinum']);
    expect(badges(2)).toEqual(['100%', 'platinum']);
    expect(badges(3)).toEqual(['100%']);
    expect(badges(4)).toEqual([]);
    const full = el.querySelector('a[href="/games/3"] [data-poster-full-completion]')!;
    expect(full.getAttribute('aria-label')).toBe('library.fullCompletion');
    expect(full.querySelector('svg')).not.toBeNull();
  });

  it('filters by played year from the panel, loading the run facts only then', async () => {
    const { harness, router, el, listed } = await setup();
    expect(getPlayFacts).not.toHaveBeenCalled();
    const years = [...el.querySelectorAll<HTMLButtonElement>('[data-filter-years] button')];
    expect(years.map((b) => b.textContent?.trim())).toEqual(['library.filters.anyYear', '2024', '2023']);

    years[1].click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games?year=2024');
    expect(getPlayFacts).toHaveBeenCalledTimes(1);
    // A 2024 run (game 1) or 2024 online hours (game 3).
    expect(listed()).toEqual(['/games/1', '/games/3']);
    expect(el.querySelector('[aria-label="library.filters.active"] > span')!.textContent).toContain('library.filters.yearChip');
  });

  it('applies the stats links: played year, days to finish, run hours and release decade', async () => {
    const { harness, listed } = await setup();
    await harness.navigateByUrl('/games?year=2023');
    expect(listed()).toEqual(['/games/2']);
    await harness.navigateByUrl('/games?days=8-30');
    expect(listed()).toEqual(['/games/1']);
    await harness.navigateByUrl('/games?hours=10-30&year=2024');
    expect(listed()).toEqual(['/games/1']);
    await harness.navigateByUrl('/games?decade=2020');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3', '/games/4']);
    await harness.navigateByUrl('/games?decade=1990');
    expect(listed()).toEqual([]);
  });

  it('filters by release year from the eras release-year rows, with a removable chip', async () => {
    const { harness, router, el, listed } = await setup();
    await harness.navigateByUrl('/games?released=2020');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3', '/games/4']);
    const chips = () => [...el.querySelectorAll('[aria-label="library.filters.active"] > span')];
    expect(chips()).toHaveLength(1);
    expect(chips()[0].textContent).toContain('library.filters.releasedChip');
    await harness.navigateByUrl('/games?released=2021');
    expect(listed()).toEqual([]);
    chips()[0].querySelector<HTMLButtonElement>('button')!.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games');
  });

  const statusCounts = (el: HTMLElement) =>
    [...el.querySelectorAll('[aria-label="library.statusLabel"] button .font-mono')].map((c) => c.textContent?.trim());

  it('waits for the run facts with a skeleton and unknown counters, not zeros', async () => {
    const { harness, el, listed } = await setup();
    const facts = new Subject<PlayFacts>();
    getPlayFacts.mockImplementation(() => facts);
    await harness.navigateByUrl('/games?year=2024');
    expect(listed()).toEqual([]);
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(statusCounts(el).every((c) => c === '…')).toBe(true);

    facts.next(PLAY_FACTS);
    await harness.fixture.whenStable();
    expect(listed()).toEqual(['/games/1', '/games/3']);
    expect(statusCounts(el)[0]).toBe('2');
  });

  it('shows an error with retry and clear when the API has no play facts (older API: 404)', async () => {
    const { harness, router, el, listed } = await setup();
    getPlayFacts.mockImplementation(() => throwError(() => new HttpErrorResponse({ status: 404 })));
    await harness.navigateByUrl('/games?year=2024');
    expect(el.querySelector('[data-play-error]')).not.toBeNull();
    expect(statusCounts(el).every((c) => c === '…')).toBe(true);

    getPlayFacts.mockImplementation(() => of(PLAY_FACTS));
    el.querySelector<HTMLButtonElement>('[data-play-retry]')!.click();
    await harness.fixture.whenStable();
    expect(el.querySelector('[data-play-error]')).toBeNull();
    expect(listed()).toEqual(['/games/1', '/games/3']);
    expect(router.url).toBe('/games?year=2024');
  });

  it('fetches the run facts again when a run filter is set anew after a failure, and after a saved run', async () => {
    const { harness, listed } = await setup();
    getPlayFacts.mockImplementation(() => throwError(() => new Error('offline')));
    await harness.navigateByUrl('/games?year=2024');
    await harness.navigateByUrl('/games');
    getPlayFacts.mockImplementation(() => of(PLAY_FACTS));
    await harness.navigateByUrl('/games?days=8-30');
    expect(getPlayFacts).toHaveBeenCalledTimes(2);
    expect(listed()).toEqual(['/games/1']);

    saved$.next({});
    await harness.fixture.whenStable();
    expect(getPlayFacts).toHaveBeenCalledTimes(3);
  });

  it('follows URL changes such as back navigation between run filters', async () => {
    const { harness, router, listed } = await setup();
    await router.navigateByUrl('/games?year=2024');
    await harness.fixture.whenStable();
    await router.navigateByUrl('/games?year=2023');
    await harness.fixture.whenStable();
    expect(listed()).toEqual(['/games/2']);
    // What "back" does to the page: the previous URL comes in from outside (the test router's
    // mock location does not replay popstate, so the URL is set directly).
    await router.navigateByUrl('/games?year=2024');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games?year=2024');
    expect(listed()).toEqual(['/games/1', '/games/3']);
  });

  it('checks platform and year on the same run, and keeps the platform when the year chip goes', async () => {
    const { harness, router, el, listed } = await setup();
    await harness.navigateByUrl('/games?platform=2&year=2023');
    expect(listed()).toEqual(['/games/2']);
    await harness.navigateByUrl('/games?platform=1&year=2023');
    // Game 2 has a PS5 and a 2023 run, but not a PS5 run of 2023.
    expect(listed()).toEqual([]);

    const yearChip = [...el.querySelectorAll('[aria-label="library.filters.active"] > span')].find((c) =>
      c.textContent?.includes('library.filters.yearChip'),
    )!;
    yearChip.querySelector<HTMLButtonElement>('button')!.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games?platform=1');
    expect(listed()).toEqual(['/games/1', '/games/2']);
  });

  it('lists and counts the status of the runs on the picked platform, also when the facts fail', async () => {
    const { harness, el, listed } = await setup();
    await harness.navigateByUrl('/games?platform=1&status=COMPLETADO');
    expect(listed()).toEqual(['/games/1']);
    expect(statusCounts(el)[0]).toBe('2');

    getPlayFacts.mockImplementation(() => throwError(() => new Error('offline')));
    await harness.navigateByUrl('/games');
    await harness.navigateByUrl('/games?platform=1');
    expect(el.querySelector('[data-play-error]')).toBeNull();
    expect(listed()).toEqual(['/games/1', '/games/2']);
  });

  it('clears every stats filter with "Limpiar filtros"', async () => {
    const { harness, router, el } = await setup();
    await harness.navigateByUrl('/games?year=2024&decade=2020&released=2020&days=1-&hours=0-&platform=1');
    const clear = [...el.querySelectorAll<HTMLButtonElement>('[aria-label="library.filters.active"] > button')].at(-1)!;
    clear.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games');
  });

  it('removes a stats filter with its chip', async () => {
    const { harness, router, el } = await setup();
    await harness.navigateByUrl('/games?days=366-&decade=2020');
    const chips = () => [...el.querySelectorAll('[aria-label="library.filters.active"] > span')];
    expect(chips()).toHaveLength(2);
    chips()[0].querySelector<HTMLButtonElement>('button')!.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games?days=366-');
  });

  it('keeps several picked genres in the URL, the panel and the list, with one navigation per pick', async () => {
    const { harness, router, navigations, el, pick, chips, listed } = await setup();

    // Each extra genre narrows the list: games must have every picked genre.
    await pick('library-filter-genres', 'Action');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3']);
    await pick('library-filter-genres', 'RPG');
    expect(listed()).toEqual(['/games/1', '/games/2']);
    await pick('library-filter-genres', 'Puzzle');
    await harness.fixture.whenStable();

    expect(router.url).toBe('/games?genre=10,20,30');
    expect(navigations).toEqual(['/games?genre=10', '/games?genre=10,20', '/games?genre=10,20,30']);
    expect(chips('library-filter-genres')).toEqual(['Action', 'RPG', 'Puzzle']);
    expect(listed()).toEqual(['/games/1']);
    // The panel and the open list survive every pick.
    expect(el.querySelector('[role="dialog"]')).not.toBeNull();
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    // Query-only navigations never cross-fade the page: a running transition swallows the next click.
    expect(transitions.length).toBe(3);
    expect(transitions.every((t) => t.skipped)).toBe(true);
  });

  it('keeps several picked developers stable too', async () => {
    const { harness, router, navigations, pick, chips, listed } = await setup();

    await pick('library-filter-developers', 'Capcom');
    await pick('library-filter-developers', 'Valve');
    await harness.fixture.whenStable();

    expect(router.url).toBe('/games?dev=Capcom&dev=Valve');
    expect(navigations).toEqual(['/games?dev=Capcom', '/games?dev=Capcom&dev=Valve']);
    expect(chips('library-filter-developers')).toEqual(['Capcom', 'Valve']);
    expect(listed()).toEqual(['/games/1', '/games/4']);
    expect(transitions.length).toBe(2);
    expect(transitions.every((t) => t.skipped)).toBe(true);
  });

  it('narrows to games with a platinum and / or a 100%, in the URL, the count and the chips', async () => {
    const { harness, router, el, pick, listed } = await setup();
    const toggle = async (selector: string) => {
      el.querySelector<HTMLButtonElement>(selector)!.click();
      await harness.fixture.whenStable();
    };
    const chipLabels = () =>
      [...el.querySelectorAll('[aria-label="library.filters.active"] > span')].map((c) => c.textContent?.trim());
    const count = () => el.querySelector('app-library-filters button[aria-haspopup="dialog"] .font-mono')?.textContent?.trim();

    await toggle('[data-filter-platinum]');
    expect(router.url).toBe('/games?platinum=1');
    expect(listed()).toEqual(['/games/1', '/games/2']);
    await toggle('[data-filter-full-completion]');
    expect(router.url).toBe('/games?platinum=1&full=1');
    expect(listed()).toEqual(['/games/2']);
    expect(count()).toBe('2');
    expect(chipLabels()).toEqual(['library.filters.platinum', 'library.filters.fullCompletion']);

    // AND with the other panel filters
    await pick('library-filter-developers', 'Nintendo');
    expect(listed()).toEqual([]);

    // Removing a chip drops just that flag
    const platinumChip = [...el.querySelectorAll('[aria-label="library.filters.active"] > span')][0];
    platinumChip.querySelector('button')!.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games?full=1&dev=Nintendo');
    expect(listed()).toEqual(['/games/3']);
  });

  it('restores the platinum and 100% filters from the URL and clears them with the panel', async () => {
    const { harness, router, el, listed } = await setup();
    await harness.navigateByUrl('/games?full=1');
    expect(listed()).toEqual(['/games/2', '/games/3']);
    expect(el.querySelector('[data-filter-full-completion]')?.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-filter-platinum]')?.getAttribute('aria-pressed')).toBe('false');

    const clear = [...el.querySelectorAll<HTMLButtonElement>('[aria-label="library.filters.active"] button')].find(
      (b) => b.textContent?.trim() === 'library.filters.clear',
    )!;
    clear.click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/games');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3', '/games/4']);
  });
});

describe('Games library search', () => {
  async function setup() {
    /** Lets a test cancel navigations (the guard reruns on query-only changes). */
    const guard = { allow: true };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games', component: Games, canActivate: [() => guard.allow], runGuardsAndResolvers: 'always' },
        ]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(GAMES) } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create('/games');
    const router = TestBed.inject(Router);
    const navigations: string[] = [];
    router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) navigations.push(e.urlAfterRedirects);
    });
    const el = harness.routeNativeElement!;
    const input = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    const type = async (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await harness.fixture.whenStable();
    };
    const listed = () => [...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href')))];
    const pause = async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await harness.fixture.whenStable();
    };
    return { harness, router, navigations, el, input, type, listed, pause, guard };
  }

  it('filters on every keystroke but writes the URL once typing pauses', async () => {
    const { router, navigations, type, listed, pause } = await setup();

    await type('G');
    await type('Game');
    await type('Game 2');
    expect(listed()).toEqual(['/games/2']);
    expect(navigations).toEqual([]);

    await pause();
    expect(navigations).toEqual(['/games?q=Game%202']);
    expect(router.url).toBe('/games?q=Game%202');
    expect(listed()).toEqual(['/games/2']);
  });

  it('shows a search text changed from outside (back / forward, links) in the box', async () => {
    const { harness, router, input, listed } = await setup();

    await router.navigateByUrl('/games?q=Game%203');
    await harness.fixture.whenStable();

    expect(input.value).toBe('Game 3');
    expect(listed()).toEqual(['/games/3']);
  });

  it('carries a pending search into the next filter change instead of losing it', async () => {
    const { harness, router, navigations, type, el, pause } = await setup();

    await type('Game 1');
    el.querySelector<HTMLButtonElement>('[aria-label="library.statusLabel"] button[aria-checked="false"]')!.click();
    await harness.fixture.whenStable();
    await pause();

    expect(navigations.length).toBe(1);
    expect(router.url).toContain('q=Game%201');
    expect(router.url).toContain('status=');
  });

  it('never writes the URL after the page is destroyed mid-debounce', async () => {
    const { harness, navigations, type, pause } = await setup();

    await type('Game 2');
    harness.fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(navigations).toEqual([]);
  });

  it('shows the whole library again when the box is cleared while a URL write is pending', async () => {
    const { router, navigations, type, listed, pause } = await setup();

    await type('Game 2');
    await type('');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3', '/games/4']);

    await pause();
    expect(navigations).toEqual([]);
    expect(router.url).toBe('/games');
    expect(listed()).toEqual(['/games/1', '/games/2', '/games/3', '/games/4']);
  });

  it('lets a later back / forward to the same text reach the box after a cancelled search navigation', async () => {
    const { harness, router, navigations, input, type, listed, pause, guard } = await setup();

    guard.allow = false;
    await type('Game 2');
    await pause();
    expect(navigations).toEqual([]);
    expect(router.url).toBe('/games');

    // Typing again (still pending), then the URL moves to the text of the cancelled write.
    guard.allow = true;
    await type('Game 4');
    await router.navigateByUrl('/games?q=Game%202');
    await harness.fixture.whenStable();

    expect(input.value).toBe('Game 2');
    expect(listed()).toEqual(['/games/2']);
    await pause();
    expect(router.url).toBe('/games?q=Game%202');
  });
});

describe('Games library pending banner', () => {
  const pending = (id: number): Game => ({ ...game(id, [], 'Studio'), reviewStatus: 'PENDING_REVIEW' });

  async function setup(steamIds: number[], psnIds: number[]) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of([...GAMES, pending(101), pending(102)]) } },
        { provide: SteamService, useValue: { getPending: () => of(steamIds.map(pending)) } },
        { provide: PsnService, useValue: { getPending: () => of(psnIds.map(pending)) } },
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create('/games');
    return harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a[href="/sync"]');
  }

  it('names Steam when every pending game came from Steam, linking to /sync', async () => {
    const banner = await setup([101, 102], []);
    expect(banner?.textContent).toContain('library.pendingSteam');
  });

  it('names PlayStation when every pending game came from PSN', async () => {
    const banner = await setup([], [101, 102]);
    expect(banner?.textContent).toContain('library.pendingPsn');
  });

  it('uses neutral copy when the pending games came from both', async () => {
    const banner = await setup([101], [102]);
    expect(banner?.textContent).toContain('library.pendingMixed');
  });
});

describe('Games library postgame', () => {
  const postgame: Game = {
    ...game(7, [], 'Housemarque'),
    lastExperienceStatus: 'COMPLETADO',
    lastExperiencePostgame: true,
  };
  const beaten: Game = { ...game(8, [], 'Team Cherry'), lastExperienceStatus: 'COMPLETADO' };

  async function listed(url: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of([postgame, beaten]) } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, {
      remove: { imports: [Navbar] },
      add: { imports: [NavbarStub] },
    });
    const harness = await RouterTestingHarness.create(url);
    const el = harness.routeNativeElement!;
    const hrefs = [
      ...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href'))),
    ];
    return { hrefs, pills: el.querySelectorAll('[data-postgame]').length };
  }

  it('lists a game in its postgame under En curso, its poster marked with the Postgame pill', async () => {
    const { hrefs, pills } = await listed('/games?status=EN_CURSO');
    expect(hrefs).toEqual(['/games/7']);
    expect(pills).toBe(1);
  });

  it('keeps it under Completado too, next to games that are only beaten', async () => {
    const { hrefs } = await listed('/games?status=COMPLETADO');
    expect(hrefs.sort()).toEqual(['/games/7', '/games/8']);
  });
});

describe('Games library order', () => {
  const dated: Game = { ...game(1, [], 'A'), name: 'Saros', lastExperienceStatus: 'COMPLETADO', lastPlayedAt: '2026-10-20' };
  const undated: Game = { ...game(2, [], 'B'), name: 'Hades', lastExperienceStatus: 'EN_CURSO' };
  const online: Game = { ...game(3, [], 'C'), name: 'Fortnite', category: 'ONLINE' };
  const many = Array.from({ length: 12 }, (_, i) => ({ ...dated, id: 100 + i, name: `Dated ${i}` }));

  afterEach(() => localStorage.clear());

  async function setup(games: Game[], { wide = false, view = 'grid', url = '/games' } = {}) {
    localStorage.setItem('pytra_library_view', view);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }, { path: 'games/:id', component: Games }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(games) } },
        { provide: CollapseStateService, useValue: { atLeast: () => signal(wide) } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create(url);
    const el = harness.routeNativeElement!;
    const headers = () => [...el.querySelectorAll<HTMLButtonElement>('[data-library-section]')];
    const listed = () => [...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href')))];
    return { harness, el, headers, listed };
  }

  it('lists dated games, then online ones, then undated ones, in one list without section headers', async () => {
    const { headers, listed } = await setup([undated, online, dated]);
    expect(headers()).toEqual([]);
    expect(listed()).toEqual(['/games/1', '/games/3', '/games/2']);
  });

  it('keeps that order in search results', async () => {
    const hades: Game = { ...dated, id: 4, name: 'Hades II' };
    const onlineHades: Game = { ...online, id: 5, name: 'Hades Online' };
    const { listed } = await setup([undated, onlineHades, hades], { url: '/games?q=hades' });
    expect(listed()).toEqual(['/games/4', '/games/5', '/games/2']);
  });

  it('lets a chosen sort rule over the groups', async () => {
    const short: Game = { ...dated, totalHours: 5 };
    const long: Game = { ...online, totalHours: 900 };
    const { listed } = await setup([short, long], { url: '/games?sort=hours' });
    expect(listed()).toEqual(['/games/3', '/games/1']);
  });

  it('reverses a chosen sort from the URL', async () => {
    const short: Game = { ...dated, totalHours: 5 };
    const long: Game = { ...online, totalHours: 900 };
    const { listed } = await setup([short, long], { url: '/games?sort=hours&rev=1' });
    expect(listed()).toEqual(['/games/1', '/games/3']);
  });

  it('flips the direction when the chosen sort is tapped again, and a new sort starts normal', async () => {
    const short: Game = { ...dated, totalHours: 5 };
    const long: Game = { ...online, totalHours: 900 };
    const { harness, el, listed } = await setup([short, long]);
    const router = TestBed.inject(Router);
    el.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
    harness.detectChanges();
    const sortChip = (option: string) => el.querySelector<HTMLButtonElement>(`[data-sort-option="${option}"]`)!;
    sortChip('hours').click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toContain('sort=hours');
    expect(router.url).not.toContain('rev=');
    expect(listed()).toEqual(['/games/3', '/games/1']);

    sortChip('hours').click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toContain('rev=1');
    expect(listed()).toEqual(['/games/1', '/games/3']);

    sortChip('name').click();
    await harness.fixture.whenStable();
    expect(router.url).toContain('sort=name');
    expect(router.url).not.toContain('rev=');
  });

  it('filters by the rating range in the URL and shows a removable chip', async () => {
    const great: Game = { ...dated, averageRating: 9 };
    const meh: Game = { ...online, averageRating: 6 };
    const { harness, el, listed } = await setup([great, meh, undated], { url: '/games?rating=8-' });
    expect(listed()).toEqual(['/games/1']);
    const chip = [...el.querySelectorAll('[role="group"] span')]
      .find((s) => s.textContent?.includes('library.filters.ratingChipMin'))
      ?.querySelector('button');
    expect(chip).toBeDefined();
    chip!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).not.toContain('rating=');
    expect(listed()).toEqual(['/games/1', '/games/3', '/games/2']);
  });

  it('pages the desktop table over the ordered results', async () => {
    const { el, listed } = await setup([online, ...many], { wide: true, view: 'list' });
    expect(listed().length).toBe(10);
    expect(listed()).not.toContain('/games/3');
    expect(el.querySelector('app-pagination')).not.toBeNull();
  });

  it('names the tapped poster for the shared cover transition before the router snapshots the page', async () => {
    const { el } = await setup([dated, undated]);
    const link = el.querySelector<HTMLAnchorElement>('a.cover-card[href="/games/1"]')!;
    const tapped = link.querySelector<HTMLElement>('app-game-cover')!;
    const other = el.querySelector<HTMLElement>('a.cover-card[href="/games/2"] app-game-cover')!;
    // A tap lands on the cover inside the link, so the handler must use the link (currentTarget).
    tapped.click();
    // Synchronously, in the click itself: no change detection has run yet.
    expect(tapped.style.getPropertyValue('view-transition-name')).toBe('game-cover');
    expect(other.style.getPropertyValue('view-transition-name')).toBe('');
    resetCoverTransition();
  });
  it('shows every result in the grid', async () => {
    const { listed } = await setup([online, ...many]);
    expect(listed().length).toBe(13);
  });

  it('shows only the hours of online games on phones, without "played"', async () => {
    const played: Game = { ...online, totalHours: 19.07 };
    const none: Game = { ...online, id: 6, name: 'Apex', totalHours: 0 };
    for (const view of ['grid', 'list'] as const) {
      TestBed.resetTestingModule();
      const { el } = await setup([played, none], { view });
      const line = el.querySelector('a[href="/games/3"]')!.textContent!;
      expect(line).toContain(formatHours(19.07, 'es'));
      expect(line).not.toContain('library.hoursPlayed');
      expect(el.querySelector('a[href="/games/6"]')!.textContent).toContain('library.noHours');
    }
  });

  it('keeps "Próximamente" on phone posters, smaller and without its icon so it fits the column', async () => {
    const upcoming: Game = { ...undated, id: 7, name: 'Tempus Vitae', releaseDate: '2999-01-01' };
    const { el } = await setup([upcoming]);
    const badge = el.querySelector('a[href="/games/7"] app-upcoming-badge')!;
    const label = badge.querySelector('[data-upcoming-label]')!;
    expect(label.textContent).toContain('game.upcoming');
    expect(label.classList).not.toContain('max-sm:sr-only');
    expect(label.classList).toContain('truncate');
    expect(badge.classList).toContain('max-sm:text-[10px]');
    expect(badge.querySelector('[data-upcoming-icon]')!.classList).toContain('max-sm:hidden');
  });

  it('drops the chip row of a single player poster: its type tells nothing', async () => {
    const { el } = await setup([{ ...dated, category: 'SINGLEPLAYER' }]);
    expect(el.querySelector('a[href="/games/1"] [data-poster-chips]')).toBeNull();
  });

  it("shows each poster's run status as a coloured line, in the status pill colours", async () => {
    const abandoned: Game = { ...dated, id: 4, name: 'Anthem', lastExperienceStatus: 'ABANDONADO', totalHours: 31 };
    const { el } = await setup([dated, undated, abandoned]);
    for (const [id, status, tone] of [
      [1, 'COMPLETADO', 'success'],
      [2, 'EN_CURSO', 'brand-lighter'],
      [4, 'ABANDONADO', 'danger'],
    ] as const) {
      const line = el.querySelector(`a[href="/games/${id}"] [data-poster-status]`)!;
      const label = line.querySelector('[data-status-label]')!;
      expect(label.textContent?.trim()).toBe(`status.${status}`);
      expect(label.classList).toContain(`text-${tone}`);
      expect(line.querySelector('[data-status-dot]')!.classList).toContain(`bg-${tone}`);
    }
    expect(el.querySelector('a[href="/games/4"] [data-poster-status]')!.textContent).toContain(formatHours(31, 'es'));
  });

  it('sticks the search, filters and status under the top bar, but not the active filter chips', async () => {
    const { el } = await setup([dated], { url: '/games?category=ONLINE' });
    const toolbar = el.querySelector('[data-library-toolbar]')!;
    expect(toolbar.classList).toContain('sticky');
    expect(toolbar.classList).toContain('pt-under-top-bar');
    expect(toolbar.querySelector('input[type="search"]')).not.toBeNull();
    expect(toolbar.querySelector('app-library-filters')).not.toBeNull();
    expect(toolbar.querySelector('app-library-status-picker')).not.toBeNull();
    const chips = el.querySelector('[role="group"][aria-label="library.filters.active"]')!;
    expect(chips).not.toBeNull();
    expect(toolbar.contains(chips)).toBe(false);
  });

  it('only shows the toolbar backdrop once it is stuck under the top bar', async () => {
    const { el } = await setup([dated]);
    const toolbar = el.querySelector('[data-library-toolbar]')!;
    expect(toolbar.hasAttribute('appStuck')).toBe(true);
    expect(toolbar.classList).toContain('before:opacity-0');
    expect(toolbar.classList).toContain('data-stuck:before:opacity-100');
    // Desktop: the page's own background, no line, so it never reads as a band.
    expect(toolbar.classList).toContain('md:before:bg-bg');
    expect(toolbar.classList).toContain('md:before:border-b-0');
  });

  it("keeps each poster's chips and hours together at the bottom of its card, so the hours line up across a row", async () => {
    const { el } = await setup([dated, undated]);
    for (const id of [1, 2]) {
      const bottom = el.querySelector(`a[href="/games/${id}"] [data-poster-bottom]`)!;
      expect(bottom.classList).toContain('mt-auto');
      expect(bottom.querySelector('[data-poster-status]')).not.toBeNull();
    }
  });

  it('marks each row of the phone list with its run status icon instead of a coloured dot', async () => {
    const { el } = await setup([dated, undated], { view: 'list' });
    for (const [id, status] of [[1, 'COMPLETADO'], [2, 'EN_CURSO']] as const) {
      const icon = el.querySelector(`a[href="/games/${id}"] [data-status-icon]`)!;
      expect(icon.querySelector('svg')).not.toBeNull();
      expect(icon.getAttribute('aria-label')).toBe(`status.${status}`);
    }
  });

  it('frames each poster in its own card: cover, name and meta together', async () => {
    const { el } = await setup([dated]);
    const card = el.querySelector('a.cover-card[href="/games/1"]')!;
    expect(card.hasAttribute('data-poster-card')).toBe(true);
    expect(card.querySelector('app-game-cover')).not.toBeNull();
    expect(card.querySelector('[data-poster-title]')).not.toBeNull();
    expect(card.querySelector('[data-poster-meta]')).not.toBeNull();
  });
});

describe('Games library DLCs', () => {
  const base: Game = { ...game(1, [], 'Mobius'), name: 'Outer Wilds', lastExperienceStatus: 'COMPLETADO', experienceCount: 1 };
  const dlc: Game = { ...game(2, [], 'Mobius'), name: 'Echoes of the Eye', parentGameId: 1, parentGameName: 'Outer Wilds', experienceCount: 1 };
  const plain: Game = { ...game(3, [], 'Team Cherry'), name: 'Hollow Knight' };

  afterEach(() => localStorage.clear());

  async function setup(view: 'grid' | 'list', { wide = false, url = '/games' } = {}) {
    localStorage.setItem('pytra_library_view', view);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of([base, dlc, plain]) } },
        { provide: CollapseStateService, useValue: { atLeast: () => signal(wide) } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create(url);
    const el = harness.routeNativeElement!;
    const listed = () => [...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href')))];
    const badge = (id: number) => el.querySelector(`a[href="/games/${id}"] app-dlc-badge`);
    return { harness, el, listed, badge };
  }

  it('lists each DLC with its own card marked DLC, and the base game card with its DLC count, in every layout', async () => {
    for (const [view, wide] of [['grid', false], ['list', false], ['list', true]] as const) {
      const { listed, badge } = await setup(view, { wide });
      expect(listed().sort()).toEqual(['/games/1', '/games/2', '/games/3']);
      expect(badge(1)?.textContent).toContain('library.dlcCount');
      expect(badge(2)?.textContent?.trim()).toBe('library.dlc');
      expect(badge(3)).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it("finds the DLC itself when searching its name", async () => {
    const { listed } = await setup('grid', { url: '/games?q=echoes' });
    expect(listed()).toEqual(['/games/2']);
  });

  it('counts DLCs as games in the header', async () => {
    const { el, harness } = await setup('grid');
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('xx', { common: { games: '{{count}} games' }, library: { runsCount: '{{count}} runs' } });
    translate.use('xx');
    harness.detectChanges();
    expect(el.querySelector('h1')?.parentElement?.textContent).toContain('3 games · 2 runs');
  });
});

describe('Games library polish', () => {
  const playing: Game = { ...game(1, [], 'A'), name: 'Hades', lastExperienceStatus: 'EN_CURSO', experienceCount: 1, totalHours: 31, lastPlayedYear: 2026 };
  const beaten: Game = { ...game(2, [], 'B'), name: 'Saros', lastExperienceStatus: 'COMPLETADO', experienceCount: 1, totalHours: 84, lastPlayedYear: 2025, averageRating: 9 };
  const arena: Game = { ...game(3, [], 'C'), name: 'Fortnite', category: 'ONLINE', totalHours: 10 };
  const coop: Game = { ...game(4, [], 'D'), name: 'Deep Rock', category: 'HYBRID' };
  const unplayed: Game = { ...game(5, [], 'E'), name: 'Alan Wake' };

  afterEach(() => localStorage.clear());

  async function setup(games: Game[], { wide = false, view = 'grid', url = '/games' } = {}) {
    localStorage.setItem('pytra_library_view', view);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games', component: Games }, { path: 'games/:id', component: Games }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(games) } },
        { provide: CollapseStateService, useValue: { atLeast: () => signal(wide) } },
        ...NO_PENDING,
      ],
    });
    TestBed.overrideComponent(Games, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const harness = await RouterTestingHarness.create(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement!;
    const router = TestBed.inject(Router);
    const listed = () => [...new Set([...el.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href')))];
    const tabs = () =>
      [...el.querySelectorAll('[data-library-toolbar] [role="radiogroup"][aria-label="library.statusLabel"] [role="radio"]')].map(
        (b) => b.textContent!.replace(/[\s\d…]+/g, ''),
      );
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    return { harness, el, router, listed, tabs, settle };
  }

  describe('Online is a type, not a status tab', () => {
    it('has no Online tab and lists online-only games under Todos, not Pendientes', async () => {
      const { tabs, listed, router, settle } = await setup([playing, arena, coop, unplayed]);
      expect(tabs()).not.toContain('library.status.ONLINE');
      expect(listed()).toEqual(expect.arrayContaining(['/games/3', '/games/4']));
      await router.navigateByUrl('/games?status=PENDIENTE');
      await settle();
      expect(listed()).toEqual(['/games/5']);
    });

    it('turns an old status=ONLINE link into Todos with the Online type filter', async () => {
      const { router, listed, el } = await setup([playing, arena, unplayed], { url: '/games?status=ONLINE' });
      expect(router.url).not.toContain('status=');
      expect(router.url).toContain('category=ONLINE');
      expect(listed()).toEqual(['/games/3']);
      expect(el.querySelector('[data-library-toolbar] [aria-label="library.statusLabel"] [role="radio"][aria-checked="true"]')!.textContent).toContain('library.status.ALL');
    });
  });

  describe('empty status tabs', () => {
    it('hides the tabs without games, except Todos', async () => {
      const { tabs } = await setup([playing, beaten], { wide: true });
      expect(tabs()).toEqual(['library.status.ALL', 'library.status.EN_CURSO', 'library.status.COMPLETADO']);
    });

    it('keeps an empty tab reached by URL, with its 0 and the empty state', async () => {
      const { tabs, el } = await setup([playing, beaten], { wide: true, url: '/games?status=PROBADO' });
      expect(tabs()).toEqual(['library.status.ALL', 'library.status.EN_CURSO', 'library.status.COMPLETADO', 'library.status.PROBADO']);
      expect(el.textContent).toContain('library.noMatches');
    });
  });

  describe('sort at sight', () => {
    it('shows the current sort and its direction on a compact button next to the filters', async () => {
      const { el } = await setup([playing, beaten]);
      const trigger = el.querySelector('[data-library-toolbar] [data-sort-trigger]')!;
      expect(trigger.textContent).toContain('library.sort.recent');
      expect(trigger.textContent).toContain('↓');
      TestBed.resetTestingModule();
      const again = await setup([playing, beaten], { url: '/games?sort=name' });
      const byName = again.el.querySelector('[data-sort-trigger]')!;
      expect(byName.textContent).toContain('library.sort.name');
      expect(byName.textContent).toContain('↑');
    });

    it('changes the sort and its direction from its menu, in sync with the panel', async () => {
      const { el, router, settle, listed } = await setup([playing, beaten]);
      el.querySelector<HTMLButtonElement>('[data-sort-trigger]')!.click();
      await settle();
      const options = [...el.querySelectorAll<HTMLElement>('[data-sort-menu] [data-sort-menu-option]')];
      expect(options.map((o) => o.getAttribute('data-sort-menu-option'))).toEqual(['recent', 'name', 'rating', 'hours']);
      el.querySelector<HTMLElement>('[data-sort-menu-option="hours"]')!.click();
      await settle();
      expect(router.url).toContain('sort=hours');
      expect(router.url).not.toContain('rev=');
      expect(el.querySelector('[data-sort-menu]')).toBeNull();
      expect(el.querySelector('[data-sort-trigger]')!.textContent).toContain('library.sort.hours');
      expect(listed()).toEqual(['/games/2', '/games/1']);

      el.querySelector<HTMLButtonElement>('[data-sort-trigger]')!.click();
      await settle();
      el.querySelector<HTMLElement>('[data-sort-menu-direction="reversed"]')!.click();
      await settle();
      expect(router.url).toContain('sort=hours');
      expect(router.url).toContain('rev=1');
      expect(el.querySelector('[data-sort-trigger]')!.textContent).toContain('↑');
      expect(listed()).toEqual(['/games/1', '/games/2']);

      el.querySelector<HTMLButtonElement>('app-library-filters button[aria-haspopup="dialog"]')!.click();
      await settle();
      expect(el.querySelector('[data-sort-option="hours"]')!.getAttribute('aria-checked')).toBe('true');
    });

    it('sorts the list by its column headers, the second click reversing, with arrows and aria-sort', async () => {
      const { el, router, settle } = await setup([playing, beaten], { wide: true, view: 'list' });
      const header = (column: string) => el.querySelector<HTMLElement>(`[data-sort-column="${column}"]`)!;
      expect(header('recent').getAttribute('aria-sort')).toBe('descending');
      expect(header('name').getAttribute('aria-sort')).toBe('none');
      header('name').querySelector('button')!.click();
      await settle();
      expect(router.url).toContain('sort=name');
      expect(header('name').getAttribute('aria-sort')).toBe('ascending');
      expect(header('name').textContent).toContain('↑');
      expect(header('recent').getAttribute('aria-sort')).toBe('none');

      header('name').querySelector('button')!.click();
      await settle();
      expect(router.url).toContain('rev=1');
      expect(header('name').getAttribute('aria-sort')).toBe('descending');
      expect(header('name').textContent).toContain('↓');

      header('rating').querySelector('button')!.click();
      await settle();
      expect(router.url).toContain('sort=rating');
      expect(router.url).not.toContain('rev=');
      for (const column of ['hours', 'recent']) expect(header(column).querySelector('button')).not.toBeNull();
    });
  });

  describe('type and status on cards and rows', () => {
    it('shows the type pill only for online and hybrid games, on posters and phone rows', async () => {
      for (const view of ['grid', 'list'] as const) {
        const { el } = await setup([playing, arena, coop], { view });
        expect(el.querySelector('a[href="/games/1"] app-category-badge')).toBeNull();
        expect(el.querySelector('a[href="/games/3"] app-category-badge')).not.toBeNull();
        expect(el.querySelector('a[href="/games/4"] app-category-badge')).not.toBeNull();
        TestBed.resetTestingModule();
      }
    });

    it('colours the status of a phone row and keeps its line on one line', async () => {
      const { el } = await setup([beaten], { view: 'list' });
      const line = el.querySelector('a[href="/games/2"] [data-row-status]')!;
      expect(line.classList).toContain('whitespace-nowrap');
      expect(line.querySelector('[data-status-label]')!.classList).toContain('text-success');
      expect(line.textContent).toContain('library.runsCount');
      expect(line.textContent).toContain(formatHours(84, 'es'));
    });

    it('names a game without runs "Sin empezar", never "Sin partidas"', async () => {
      for (const view of ['grid', 'list'] as const) {
        const { el } = await setup([unplayed], { view });
        expect(el.querySelector('a[href="/games/5"]')!.textContent).toContain('library.notStarted');
        expect(el.textContent).not.toContain('library.noRuns');
        TestBed.resetTestingModule();
      }
    });
  });
});
