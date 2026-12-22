import { buildPlayIndex } from './play-filters.logic';
import { Game } from '../../core/models/game.model';
import {
  LibraryQuery,
  countByStatus,
  LibraryStatusFilter,
  matchesLibraryStatus,
  filterGames,
  orderLibraryResults,
  isInPostgame,
  noRunsLabel,
  librarySectionOf,
  isLibraryGame,
  isOnlineOnly,
  isUpcoming,
  pendingSource,
  pendingSummary,
  matchesAchievements,
  matchesCategory,
  parseCategoryFilter,
  parseFlag,
  serializeFlag,
  lastPlayedKey,
  libraryPlatforms,
  matchesPlatforms,
  matchesGenres,
  libraryGenres,
  libraryStatusLine,
  panelFilterCount,
  parseIdList,
  pruneIds,
  serializeIdList,
  matchesStatus,
  paginate,
  parseLibraryView,
  parsePage,
  parseSort,
  parseStatusFilter,
  sortGames,
  libraryNames,
  matchesName,
  matchesText,
  parseNameList,
  pruneNames,
  serializeNameList,
  gameRating,
  isDlc,
  dlcIndex,
  dlcCount,
  LIBRARY_STATUS_FILTERS,
  matchesRating,
  parseRatingRange,
  serializeRatingRange,
  parseReverse,
  scopeToMatchedRuns,
  legacyStatusCategory,
  visibleStatusTabs,
  sortDirection,
  libraryStatusBadge,
} from './library.logic';

const PC = { id: 1, name: 'PC', color: '#8A857C' };
const PS5 = { id: 2, name: 'PS5', color: '#4F7BE8' };
const SWITCH = { id: 14, name: 'Switch', color: '#E0524C' };
const DS = { id: 20, name: 'DS', color: '#E0524C' };

function game(overrides: Partial<Game> & { id: number; name: string }): Game {
  return {
    developer: null,
    publisher: null,
    releaseDate: null,
    category: 'SINGLEPLAYER',
    sagaId: null,
    sagaName: null,
    coverImageUrl: null,
    reviewStatus: 'CONFIRMED',
    genres: [],
    updatedAt: '2025-01-01T00:00:00',
    experienceCount: 0,
    totalHours: 0,
    bestRating: null,
    lastExperienceStatus: null,
    lastPlayedYear: null,
    hasPlatinum: false,
    platforms: [],
    platformRefs: [],
    lastPlayedAt: null,
    ...overrides,
  };
}

const hollow = game({ id: 1, name: 'Hollow Knight', experienceCount: 1, totalHours: 40, bestRating: 9.5, lastExperienceStatus: 'COMPLETADO', lastPlayedYear: 2023 });
const pokemon = game({ id: 2, name: 'Pokémon Rojo', experienceCount: 2, totalHours: 80, bestRating: 8, lastExperienceStatus: 'EN_CURSO', lastPlayedYear: 2025 });
const celeste = game({ id: 3, name: 'Celeste', experienceCount: 1, totalHours: 10, bestRating: 9.25, lastExperienceStatus: 'ABANDONADO', lastPlayedYear: 2023, updatedAt: '2025-06-01T00:00:00' });
const unplayed = game({ id: 4, name: 'Alan Wake' });
const planned = game({ id: 5, name: 'Bloodborne', backlog: true });
const all = [hollow, pokemon, celeste, unplayed, planned];

describe('library logic', () => {
  it('keeps Steam games pending review out of the library', () => {
    expect(isLibraryGame(hollow)).toBe(true);
    expect(isLibraryGame({ ...hollow, reviewStatus: 'PENDING_REVIEW' })).toBe(false);
  });

  describe('status filter', () => {
    it('matches the last run status; Pendientes also covers games without runs', () => {
      expect(matchesStatus(hollow, 'COMPLETADO')).toBe(true);
      expect(matchesStatus(hollow, 'EN_CURSO')).toBe(false);
      expect(matchesStatus(unplayed, 'PENDIENTE')).toBe(true);
      expect(matchesStatus(planned, 'PENDIENTE')).toBe(true);
      expect(matchesStatus(unplayed, 'ALL')).toBe(true);
    });

    it('shows a game whose last run is in its postgame under both En curso and Completado', () => {
      const postgame = { ...hollow, lastExperiencePostgame: true };
      expect(matchesStatus(postgame, 'EN_CURSO')).toBe(true);
      expect(matchesStatus(postgame, 'COMPLETADO')).toBe(true);
      expect(isInPostgame(postgame)).toBe(true);
      expect(isInPostgame(hollow)).toBe(false);
      expect(countByStatus([...all, { ...postgame, id: 99 }])).toEqual({
        ALL: 6, EN_CURSO: 2, COMPLETADO: 2, ABANDONADO: 1, PROBADO: 0, PENDIENTE: 2,
      });
    });

    it('lists backlog games under Pendientes, also when they have runs or are online', () => {
      const replay = { ...hollow, backlog: true };
      const arena = game({ id: 6, name: 'Fortnite', category: 'ONLINE', backlog: true });
      expect(matchesStatus(replay, 'PENDIENTE')).toBe(true);
      expect(matchesStatus(replay, 'COMPLETADO')).toBe(true);
      expect(matchesStatus(arena, 'PENDIENTE')).toBe(true);
      expect(matchesStatus(hollow, 'PENDIENTE')).toBe(false);
      expect(matchesStatus(game({ id: 7, name: 'Apex', category: 'ONLINE' }), 'PENDIENTE')).toBe(false);
    });

    it('names a game without runs Pendiente when it is in the backlog, else "Sin empezar"', () => {
      expect(noRunsLabel(planned)).toBe('library.backlog');
      expect(noRunsLabel(unplayed)).toBe('library.notStarted');
      expect(noRunsLabel(game({ id: 6, name: 'Fortnite', category: 'ONLINE' }))).toBe('library.online');
      expect(noRunsLabel(game({ id: 6, name: 'Fortnite', category: 'ONLINE', backlog: true }))).toBe('library.backlog');
    });

    it('counts every tab', () => {
      expect(countByStatus(all)).toEqual({ ALL: 5, EN_CURSO: 1, COMPLETADO: 1, ABANDONADO: 1, PROBADO: 0, PENDIENTE: 2 });
    });

    it('lists a game whose last run was only tried under Probados, apart from the abandoned ones', () => {
      const tried = { ...hollow, lastExperienceStatus: 'PROBADO' as const };
      expect(matchesStatus(tried, 'PROBADO')).toBe(true);
      expect(matchesStatus(tried, 'ABANDONADO')).toBe(false);
      // What you are playing first; Online is a game type (the panel's Tipo filter), not a status tab.
      expect(LIBRARY_STATUS_FILTERS).toEqual(['ALL', 'EN_CURSO', 'COMPLETADO', 'PROBADO', 'ABANDONADO', 'PENDIENTE']);
      expect(countByStatus([tried])).toMatchObject({ PROBADO: 1, ABANDONADO: 0 });
    });
  });

  describe('filterGames', () => {
    it('matches names ignoring case and accents', () => {
      const result = filterGames(all, { text: '  POKEMON ', status: 'ALL', sort: 'name' });
      expect(result.map((g) => g.id)).toEqual([2]);
    });

    it('combines the text and status filters', () => {
      expect(filterGames(all, { text: 'e', status: 'PENDIENTE', sort: 'name' }).map((g) => g.id)).toEqual([4, 5]);
    });

    it('filters by platform (games with a run on it)', () => {
      const pc = game({ id: 10, name: 'Hades', platformRefs: [PC, SWITCH] });
      const ps = game({ id: 11, name: 'Astro Bot', platformRefs: [PS5] });
      const list = [pc, ps, unplayed];
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', platforms: ['14'] }).map((g) => g.id)).toEqual([10]);
      // ANY of the picked platforms.
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', platforms: ['14', '2'] }).map((g) => g.id)).toEqual([11, 10]);
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', platforms: [] })).toHaveLength(3);
      expect(matchesPlatforms(unplayed, ['1'])).toBe(false);
      expect(matchesPlatforms(game({ id: 12, name: 'X', platformRefs: null }), ['1'])).toBe(false);
    });

    it('filters by genre: a game matches only with ALL picked genres', () => {
      const rpg = { id: 1, name: 'RPG' };
      const acc = { id: 2, name: 'ACCIÓN' };
      const both = game({ id: 10, name: 'Elden Ring', genres: [rpg, acc] });
      const action = game({ id: 11, name: 'DOOM', genres: [acc] });
      const list = [both, action, unplayed];
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', genres: [1] }).map((g) => g.id)).toEqual([10]);
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', genres: [1, 2] }).map((g) => g.id)).toEqual([10]);
      expect(filterGames(list, { text: '', status: 'ALL', sort: 'name', genres: [2] }).map((g) => g.id)).toEqual([11, 10]);
      expect(matchesGenres(unplayed, [])).toBe(true);
      expect(matchesGenres(game({ id: 12, name: 'X', genres: undefined as never }), [1])).toBe(false);
      expect(libraryGenres(list, (n) => n.toLowerCase())).toEqual([
        { id: 2, label: 'acción' },
        { id: 1, label: 'rpg' },
      ]);
    });

    it('combines panel filters with AND across kinds and counts them', () => {
      const a = game({ id: 10, name: 'A', category: 'ONLINE', platformRefs: [PC], genres: [{ id: 1, name: 'RPG' }] });
      const b = game({ id: 11, name: 'B', category: 'SINGLEPLAYER', platformRefs: [PC], genres: [{ id: 1, name: 'RPG' }] });
      const query = { text: '', status: 'ALL' as const, sort: 'name' as const, category: 'ONLINE' as const, platforms: ['1'], genres: [1] };
      expect(filterGames([a, b], query).map((g) => g.id)).toEqual([10]);
      expect(panelFilterCount(query)).toBe(3);
      expect(panelFilterCount({ category: 'ALL', platforms: [], genres: [] })).toBe(0);
    });

    it('lists the platforms present in the games, distinct and by name', () => {
      const list = [
        game({ id: 10, name: 'Hades', platformRefs: [PC, SWITCH] }),
        game({ id: 11, name: 'Astro Bot', platformRefs: [PS5, PC] }),
        game({ id: 12, name: 'Pokémon Platino', platformRefs: [DS] }),
        unplayed,
      ];
      expect(libraryPlatforms(list).map((p) => p.name)).toEqual(['DS', 'PC', 'PS5', 'Switch']);
      expect(libraryPlatforms([unplayed])).toEqual([]);
    });
  });

  describe('sortGames', () => {
    it('sorts by name', () => {
      expect(sortGames(all, 'name').map((g) => g.name)).toEqual([
        'Alan Wake',
        'Bloodborne',
        'Celeste',
        'Hollow Knight',
        'Pokémon Rojo',
      ]);
    });

    it('sorts by rating, highest first and unrated last', () => {
      expect(sortGames(all, 'rating').map((g) => g.id)).toEqual([1, 3, 2, 4, 5]);
    });

    it("sorts by the game's average rating when the API sends it, not its best run", () => {
      const replayed = { ...pokemon, bestRating: 10, averageRating: 7 };
      expect(sortGames([replayed, hollow, celeste], 'rating').map((g) => g.id)).toEqual([1, 3, 2]);
      expect(gameRating(replayed)).toBe(7);
      expect(gameRating(hollow)).toBe(9.5);
    });

    it('sorts by hours, games without hours last', () => {
      expect(sortGames(all, 'hours').map((g) => g.id)).toEqual([2, 1, 3, 4, 5]);
    });

    it('sorts by last played year, then most recently updated; never played last', () => {
      expect(sortGames(all, 'recent').map((g) => g.id)).toEqual([2, 3, 1, 4, 5]);
    });

    it('sorts by lastPlayedAt, falling back to the year of the last run', () => {
      const march = game({ id: 20, name: 'March', lastPlayedAt: '2024-03-10', lastPlayedYear: 2024 });
      const june = game({ id: 21, name: 'June', lastPlayedAt: '2024-06-01', lastPlayedYear: 2024 });
      const yearOnly = game({ id: 22, name: 'Year only', lastPlayedYear: 2024 });
      const older = game({ id: 23, name: 'Older', lastPlayedAt: '2023-12-31', lastPlayedYear: 2023 });
      expect(sortGames([older, march, yearOnly, june, unplayed], 'recent').map((g) => g.id)).toEqual([22, 21, 20, 23, 4]);
      expect(lastPlayedKey(march)).toBe('2024-03-10');
      expect(lastPlayedKey(yearOnly)).toBe('2024-12-31');
      expect(lastPlayedKey(unplayed)).toBeNull();
    });

    it('does not mutate the input', () => {
      const input = [...all];
      sortGames(input, 'name');
      expect(input).toEqual(all);
    });
  });

  describe('paginate', () => {
    const items = Array.from({ length: 23 }, (_, i) => i);

    it('slices the requested page', () => {
      expect(paginate(items, 2, 10)).toEqual({ items: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19], page: 2, totalPages: 3, total: 23 });
      expect(paginate(items, 3, 10).items).toEqual([20, 21, 22]);
    });

    it('clamps out-of-range pages', () => {
      expect(paginate(items, 99, 10).page).toBe(3);
      expect(paginate(items, 0, 10).page).toBe(1);
      expect(paginate([], 4, 10)).toEqual({ items: [], page: 1, totalPages: 1, total: 0 });
    });
  });

  describe('query param parsing', () => {
    it('falls back to defaults for unknown values', () => {
      expect(parseStatusFilter('COMPLETADO')).toBe('COMPLETADO');
      expect(parseStatusFilter('nope')).toBe('ALL');
      expect(parseStatusFilter(null)).toBe('ALL');
      expect(parseSort('hours')).toBe('hours');
      expect(parseSort('constructor')).toBe('recent');
      expect(parsePage('3')).toBe(3);
      expect(parsePage('-1')).toBe(1);
      expect(parsePage('abc')).toBe(1);
      expect(parsePage('2.5')).toBe(1);
      expect(parseIdList('14')).toEqual([14]);
      expect(parseIdList('014,3, 3 ,7')).toEqual([14, 3, 7]);
      expect(parseIdList('PS5,1.5,-2,0,,99999999999')).toEqual([]);
      expect(parseIdList(null)).toEqual([]);
      expect(parseIdList(Array.from({ length: 50 }, (_, i) => i + 1).join(','))).toHaveLength(30);
    });

    it('round-trips id lists through the URL', () => {
      expect(serializeIdList([3, 14])).toBe('3,14');
      expect(parseIdList(serializeIdList([3, 14]))).toEqual([3, 14]);
      expect(serializeIdList([])).toBeNull();
      expect(parseIdList(serializeIdList([]))).toEqual([]);
    });
  });
});

describe('pruneIds', () => {
  it('drops filter ids the library does not have, keeping the order', () => {
    expect(pruneIds([999, 3, 7], [7, 3])).toEqual([3, 7]);
    expect(pruneIds(['14', '2'], ['2'])).toEqual(['2']);
    expect(pruneIds([5], [])).toEqual([]);
  });
});

describe('library status line', () => {
  it('shows only the hours for ONLINE games, "Online" for HYBRID ones without runs', () => {
    expect(libraryStatusLine(game({ id: 1, name: 'Fortnite', category: 'ONLINE' }))).toBe('played');
    expect(libraryStatusLine(game({ id: 2, name: 'COD', category: 'HYBRID' }))).toBe('online');
    expect(libraryStatusLine(game({ id: 3, name: 'COD 2', category: 'HYBRID', lastExperienceStatus: 'COMPLETADO' }))).toBe('status');
    expect(libraryStatusLine(game({ id: 4, name: 'Zelda' }))).toBe('noRuns');
  });
});

describe('online-only games', () => {
  const fortnite = game({ id: 1, name: 'Fortnite', category: 'ONLINE', lastExperienceStatus: null });
  const codNoRuns = game({ id: 2, name: 'COD', category: 'HYBRID', lastExperienceStatus: null });
  const codWithRun = game({ id: 3, name: 'COD 2', category: 'HYBRID', lastExperienceStatus: 'COMPLETADO' });
  const backlog = game({ id: 4, name: 'GTA 6', category: 'SINGLEPLAYER', lastExperienceStatus: null });

  it('are online-only when online or hybrid without runs', () => {
    expect([fortnite, codNoRuns, codWithRun, backlog].map(isOnlineOnly)).toEqual([true, true, false, false]);
  });

  it('show under Todos and never under Pendientes', () => {
    expect(matchesStatus(fortnite, 'ALL')).toBe(true);
    expect(matchesStatus(codNoRuns, 'ALL')).toBe(true);
    expect(matchesStatus(fortnite, 'PENDIENTE')).toBe(false);
    expect(matchesStatus(codNoRuns, 'PENDIENTE')).toBe(false);
    expect(matchesStatus(backlog, 'PENDIENTE')).toBe(true);
    expect(countByStatus([fortnite, codNoRuns])).toEqual({
      ALL: 2, EN_CURSO: 0, COMPLETADO: 0, ABANDONADO: 0, PROBADO: 0, PENDIENTE: 0,
    });
  });

  it('are found with the type filter set to Online', () => {
    expect(filterGames([fortnite, backlog], { text: '', status: 'ALL', sort: 'name', category: 'ONLINE' })).toEqual([fortnite]);
  });

  it('lists hybrids with runs in their run status tab', () => {
    expect(matchesStatus(codWithRun, codWithRun.lastExperienceStatus!)).toBe(true);
  });

  it('parses the library view, defaulting to the list', () => {
    expect(parseLibraryView('grid')).toBe('grid');
    expect(parseLibraryView('list')).toBe('list');
    expect(parseLibraryView(null)).toBe('grid');
    expect(parseLibraryView('poster')).toBe('grid');
  });
});

describe('category filter', () => {
  const zelda = game({ id: 1, name: 'Zelda', category: 'SINGLEPLAYER' });
  const fortnite = game({ id: 2, name: 'Fortnite', category: 'ONLINE' });
  const cod = game({ id: 3, name: 'COD', category: 'HYBRID' });
  const uncategorized = game({ id: 4, name: 'Old import', category: null });
  const games = [zelda, fortnite, cod, uncategorized];

  it('keeps every game for ALL or no category', () => {
    expect(games.filter((g) => matchesCategory(g, 'ALL'))).toHaveLength(4);
    expect(games.filter((g) => matchesCategory(g, undefined))).toHaveLength(4);
  });

  it('keeps only the games of the chosen category', () => {
    expect(filterGames(games, { text: '', status: 'ALL', sort: 'name', category: 'ONLINE' })).toEqual([fortnite]);
    expect(filterGames(games, { text: '', status: 'ALL', sort: 'name', category: 'HYBRID' })).toEqual([cod]);
    expect(filterGames(games, { text: '', status: 'ALL', sort: 'name', category: 'SINGLEPLAYER' })).toEqual([zelda]);
  });

  it('combines with the platform filter', () => {
    const ps5Online = { ...fortnite, platformRefs: [PS5] };
    expect(
      filterGames([zelda, ps5Online, cod], { text: '', status: 'ALL', sort: 'name', category: 'ONLINE', platforms: ['2'] }),
    ).toEqual([ps5Online]);
    expect(
      filterGames([zelda, ps5Online, cod], { text: '', status: 'ALL', sort: 'name', category: 'HYBRID', platforms: ['2'] }),
    ).toEqual([]);
  });

  it('parses the category query param, defaulting to ALL', () => {
    expect(parseCategoryFilter('ONLINE')).toBe('ONLINE');
    expect(parseCategoryFilter('HYBRID')).toBe('HYBRID');
    expect(parseCategoryFilter('SINGLEPLAYER')).toBe('SINGLEPLAYER');
    expect(parseCategoryFilter('online')).toBe('ALL');
    expect(parseCategoryFilter(null)).toBe('ALL');
  });
});

describe('online platforms in the library', () => {
  // The API merges online playtime platforms into platformRefs, so online-only games have platforms too.
  const fortnite = game({ id: 1, name: 'Fortnite', category: 'ONLINE', platformRefs: [PC, PS5] });
  const zelda = game({ id: 2, name: 'Zelda', platformRefs: [SWITCH] });

  it('offers the platforms of online-only games in the platform filter', () => {
    expect(libraryPlatforms([fortnite, zelda]).map((p) => p.name)).toEqual(['PC', 'PS5', 'Switch']);
  });

  it('lets online-only games match a platform', () => {
    expect(matchesPlatforms(fortnite, ['2'])).toBe(true);
    expect(matchesPlatforms(fortnite, ['14'])).toBe(false);
  });
});

describe('upcoming games', () => {
  const today = '2026-10-15';

  it('are the ones released after today', () => {
    expect(isUpcoming({ releaseDate: '2026-10-16' }, today)).toBe(true);
    expect(isUpcoming({ releaseDate: '2027-03-01' }, today)).toBe(true);
  });

  it('exclude games released today, before, or without a date', () => {
    expect(isUpcoming({ releaseDate: '2026-10-15' }, today)).toBe(false);
    expect(isUpcoming({ releaseDate: '1998-11-21' }, today)).toBe(false);
    expect(isUpcoming({ releaseDate: null }, today)).toBe(false);
  });
});

describe('developer and publisher filters', () => {
  const games = [
    game({ id: 1, name: 'Elden Ring', developer: 'FromSoftware', publisher: 'Bandai Namco' }),
    game({ id: 2, name: 'Sekiro', developer: 'FromSoftware', publisher: 'Activision' }),
    game({ id: 3, name: 'Pokémon Rojo', developer: 'Game Freak', publisher: 'Nintendo' }),
    game({ id: 4, name: 'Tekken 8', developer: ' Bandai  Namco ', publisher: 'BANDAI NAMCO' }),
    game({ id: 5, name: 'Indie', developer: null, publisher: '  ' }),
  ];
  const ids = (list: Game[]) => list.map((g) => g.id).sort();

  it('matches the search text on name, developer and publisher, accent/case-insensitively', () => {
    expect(matchesText(games[0], 'fromsoft')).toBe(true);
    expect(matchesText(games[0], 'BANDAI')).toBe(true);
    expect(matchesText(games[2], 'pokemon')).toBe(true);
    expect(matchesText(games[2], 'nintendo')).toBe(true);
    expect(matchesText(games[4], 'nintendo')).toBe(false);
    expect(ids(filterGames(games, { text: 'freak', status: 'ALL', sort: 'name' }))).toEqual([3]);
  });

  it('matches ANY name within a kind and every kind together', () => {
    expect(matchesName('FromSoftware', undefined)).toBe(true);
    expect(matchesName(null, [])).toBe(true);
    expect(matchesName(null, ['FromSoftware'])).toBe(false);
    expect(matchesName('Bandai Namco', ['bandai namco'])).toBe(true);

    const query = { text: '', status: 'ALL', sort: 'name' } as const;
    expect(ids(filterGames(games, { ...query, developers: ['FromSoftware', 'Game Freak'] }))).toEqual([1, 2, 3]);
    expect(
      ids(filterGames(games, { ...query, developers: ['FromSoftware'], publishers: ['Activision', 'Nintendo'] })),
    ).toEqual([2]);
  });

  it('counts each picked developer and publisher as a filter', () => {
    expect(panelFilterCount({ category: 'ALL', developers: ['A', 'B'], publishers: ['C'] })).toBe(3);
  });

  it('lists the distinct names present, trimmed, case/accent-merged and sorted', () => {
    expect(libraryNames(games, (g) => g.developer)).toEqual(['Bandai Namco', 'FromSoftware', 'Game Freak']);
    expect(libraryNames(games, (g) => g.publisher)).toEqual(['Activision', 'Bandai Namco', 'Nintendo']);
  });

  it('parses names from repeated URL params: cleaned, distinct, bounded', () => {
    expect(parseNameList(['  Capcom ', 'capcom', '', '   ', 'Square\nEnix','x'.repeat(101), 'Sega'])).toEqual([
      'Capcom',
      'Square Enix',
      'Sega',
    ]);
    expect(parseNameList(Array.from({ length: 50 }, (_, i) => `Studio ${i}`))).toHaveLength(30);
  });

  it('round-trips names through the URL, commas and symbols included', () => {
    const names = ['Square Enix, Inc.', 'Bandai Namco & Co', 'Ubisoft/Montreal'];
    expect(parseNameList(serializeNameList(names) ?? [])).toEqual(names);
    expect(serializeNameList([])).toBeNull();
  });

  it('prunes names the library does not have and adopts its spelling', () => {
    expect(pruneNames(['fromsoftware', 'Konami', 'BANDAI NAMCO'], ['Bandai Namco', 'FromSoftware'])).toEqual([
      'FromSoftware',
      'Bandai Namco',
    ]);
  });
});

describe('platinum and 100% filters', () => {
  const games = [
    game({ id: 1, name: 'Bloodborne', hasPlatinum: true, hasFullCompletion: true, lastExperienceStatus: 'COMPLETADO' }),
    game({ id: 2, name: 'Celeste', hasPlatinum: true, hasFullCompletion: false, lastExperienceStatus: 'COMPLETADO' }),
    game({ id: 3, name: 'Hades', hasPlatinum: false, hasFullCompletion: true, lastExperienceStatus: 'EN_CURSO' }),
    game({ id: 4, name: 'Inside', hasPlatinum: null, hasFullCompletion: undefined }),
  ];
  const ids = (list: Game[]) => list.map((g) => g.id).sort();
  const query = { text: '', status: 'ALL', sort: 'name' } as const;

  it('keeps every game while off and only the flagged ones while on', () => {
    expect(matchesAchievements(games[3], {})).toBe(true);
    expect(ids(filterGames(games, query))).toEqual([1, 2, 3, 4]);
    expect(ids(filterGames(games, { ...query, platinum: true }))).toEqual([1, 2]);
    expect(ids(filterGames(games, { ...query, fullCompletion: true }))).toEqual([1, 3]);
  });

  it('combines with each other and with the other filters (AND)', () => {
    expect(ids(filterGames(games, { ...query, platinum: true, fullCompletion: true }))).toEqual([1]);
    expect(ids(filterGames(games, { ...query, fullCompletion: true, status: 'EN_CURSO' }))).toEqual([3]);
    expect(ids(filterGames(games, { ...query, platinum: true, text: 'cel' }))).toEqual([2]);
  });

  it('counts each one as a panel filter', () => {
    expect(panelFilterCount({ category: 'ALL', platinum: true })).toBe(1);
    expect(panelFilterCount({ category: 'HYBRID', platinum: true, fullCompletion: true })).toBe(3);
    expect(panelFilterCount({ category: 'ALL', platinum: false, fullCompletion: false })).toBe(0);
  });

  it('reads and writes them as `1` URL flags', () => {
    expect(parseFlag('1')).toBe(true);
    expect(parseFlag(null)).toBe(false);
    expect(parseFlag('true')).toBe(false);
    expect(parseFlag('0')).toBe(false);
    expect(serializeFlag(true)).toBe('1');
    expect(serializeFlag(false)).toBeNull();
  });
});

describe('pendingSource', () => {
  const a = game({ id: 101, name: 'A', reviewStatus: 'PENDING_REVIEW' });
  const b = game({ id: 102, name: 'B', reviewStatus: 'PENDING_REVIEW' });

  it('is steam or psn only when every pending game is in that list', () => {
    expect(pendingSource([a, b], new Set([101, 102]), new Set())).toBe('steam');
    expect(pendingSource([a, b], new Set(), new Set([101, 102]))).toBe('psn');
  });

  it('is mixed with games from both sources, or when a source is unknown', () => {
    expect(pendingSource([a, b], new Set([101]), new Set([102]))).toBe('mixed');
    expect(pendingSource([a, b], new Set([101]), new Set())).toBe('mixed');
    expect(pendingSource([a], new Set(), new Set())).toBe('mixed');
  });
});

describe('pendingSummary', () => {
  const a = game({ id: 101, name: 'A', reviewStatus: 'PENDING_REVIEW' });
  const b = game({ id: 102, name: 'B', reviewStatus: 'PENDING_REVIEW' });

  it('counts Steam and PSN pending games together and names a single source', () => {
    expect(pendingSummary([a, b], [])).toEqual({ count: 2, source: 'steam' });
    expect(pendingSummary([], [a])).toEqual({ count: 1, source: 'psn' });
  });

  it('is mixed with both sources, counting a game in both lists once', () => {
    expect(pendingSummary([a], [b])).toEqual({ count: 2, source: 'mixed' });
    expect(pendingSummary([a, b], [b]).count).toBe(2);
  });

  it('is empty with nothing pending', () => {
    expect(pendingSummary([], []).count).toBe(0);
  });
});

describe('library order', () => {
  const dated = game({
    id: 1,
    name: 'Saros',
    lastExperienceStatus: 'COMPLETADO',
    lastPlayedAt: '2026-10-20',
  });
  const yearOnly = game({
    id: 2,
    name: 'Zelda',
    lastExperienceStatus: 'COMPLETADO',
    lastPlayedYear: 2019,
  });
  const undatedRun = game({ id: 3, name: 'Hades', lastExperienceStatus: 'EN_CURSO' });
  const noRuns = game({ id: 4, name: 'Silksong' });
  const online = game({
    id: 5,
    name: 'Fortnite',
    category: 'ONLINE',
    lastActivityAt: '2026-10-30',
  });
  const hybridNoRuns = game({ id: 6, name: 'Elden Ring Nightreign', category: 'HYBRID' });
  const hybridDated = game({
    id: 7,
    name: 'Destiny 2',
    category: 'HYBRID',
    lastExperienceStatus: 'EN_CURSO',
    lastPlayedAt: '2025-01-01',
  });

  it('tells dated games (a year is enough), online games and games without dates or runs apart', () => {
    expect(librarySectionOf(dated)).toBe('dated');
    expect(librarySectionOf(yearOnly)).toBe('dated');
    expect(librarySectionOf(undatedRun)).toBe('undated');
    expect(librarySectionOf(noRuns)).toBe('undated');
    expect(librarySectionOf(online)).toBe('online');
    expect(librarySectionOf(hybridNoRuns)).toBe('online');
    expect(librarySectionOf(hybridDated)).toBe('dated');
  });

  it.each(['name', 'rating', 'hours'] as const)('keeps the order of the %s sort, without grouping', (sort) => {
    const ordered = orderLibraryResults([online, undatedRun, dated], sort);
    expect(ordered.map((g) => g.id)).toEqual([5, 3, 1]);
  });

  it('orders dated games, then online ones, then undated ones, keeping the sorted order inside each', () => {
    const ordered = orderLibraryResults([online, undatedRun, dated, noRuns, yearOnly], 'recent');
    expect(ordered.map((g) => g.id)).toEqual([1, 2, 5, 3, 4]);
    expect(orderLibraryResults([], 'recent')).toEqual([]);
  });
});

describe('DLCs in the library', () => {
  const outerWilds = game({ id: 10, name: 'Outer Wilds', experienceCount: 1, lastExperienceStatus: 'COMPLETADO' });
  const echoes = game({ id: 11, name: 'Echoes of the Eye', parentGameId: 10, parentGameName: 'Outer Wilds', releaseDate: '2021-09-28' });
  const otherDlc = game({ id: 12, name: 'Another Expansion', parentGameId: 10, parentGameName: 'Outer Wilds', releaseDate: '2023-01-01' });
  const pending = game({ id: 13, name: 'Pending Import', reviewStatus: 'PENDING_REVIEW' });
  const orphan = game({ id: 14, name: 'Orphan DLC', parentGameId: 99 });
  const library = [outerWilds, echoes, otherDlc, hollow, orphan];

  it('tells a DLC (with a base game) from a standalone game, older APIs being standalone', () => {
    expect(isDlc(echoes)).toBe(true);
    expect(isDlc(outerWilds)).toBe(false);
    expect(isDlc({ ...outerWilds, parentGameId: undefined })).toBe(false);
  });

  it('keeps the pending rule untouched: a pending game is still not a library game', () => {
    expect(isLibraryGame(pending)).toBe(false);
    expect(isLibraryGame(echoes)).toBe(true);
  });

  it('groups DLCs by base game, in release order', () => {
    const index = dlcIndex([otherDlc, outerWilds, echoes, hollow]);
    expect(index.get(10)?.map((g) => g.id)).toEqual([11, 12]);
    expect(index.get(1)).toBeUndefined();
    expect(dlcCount(outerWilds, index)).toBe(2);
    expect(dlcCount(hollow, index)).toBe(0);
  });

  it('lists a DLC on its own: the search and the status tabs match it, not its base game', () => {
    const playing = { ...echoes, experienceCount: 1, lastExperienceStatus: 'EN_CURSO' as const };
    const cards = [outerWilds, playing, otherDlc];
    expect(filterGames(cards, { text: 'echoes', status: 'ALL', sort: 'name' }).map((g) => g.id)).toEqual([11]);
    expect(filterGames(cards, { text: '', status: 'EN_CURSO', sort: 'name' }).map((g) => g.id)).toEqual([11]);
  });
});

describe('filters checked on the same run', () => {
  const PS5 = { id: 1, name: 'PS5', color: null };
  const PC = { id: 2, name: 'PC', color: null };
  // Like Until Dawn: a plain PS5 run in 2025 (abandoned), then the platinum on PC in 2026.
  const dawn = {
    id: 1, name: 'Until Dawn', developer: 'Supermassive', genres: [], category: 'SINGLEPLAYER', reviewStatus: 'CONFIRMED',
    hasPlatinum: true, hasFullCompletion: true, lastExperienceStatus: 'COMPLETADO', platformRefs: [PS5, PC],
  } as unknown as Game;
  const run = (over: object) => ({
    experienceId: 1, gameId: 1, platformId: 1, year: 2025, status: 'ABANDONADO' as const, hours: 8, daysToFinish: null,
    platinum: false, fullCompletion: false, postgame: false, ...over,
  });
  const play = buildPlayIndex({
    runs: [
      run({}),
      run({ experienceId: 2, platformId: 2, year: 2026, status: 'COMPLETADO', platinum: true, fullCompletion: true, postgame: true }),
      run({ experienceId: 3, gameId: 9, year: 2024, status: 'COMPLETADO', platinum: true }),
    ],
    onlineYears: [{ gameId: 5, year: 2025, platformIds: [1] }, { gameId: 6, year: 2025, platformIds: [1] }],
    onlineGames: [
      { gameId: 5, platformIds: [1], platinum: true, fullCompletion: false },
      { gameId: 6, platformIds: [1], platinum: false, fullCompletion: false },
    ],
  });
  const found = (game: Game, over: Partial<LibraryQuery>) =>
    filterGames([game], { text: '', status: 'ALL', sort: 'name', ...over }, play).length === 1;
  const year = (y: number) => ({ year: y, days: null, runHours: null });

  it('asks the platinum and the 100% of a run of the played year', () => {
    for (const flag of ['platinum', 'fullCompletion'] as const) {
      expect(found(dawn, { [flag]: true, play: year(2025) })).toBe(false);
      expect(found(dawn, { [flag]: true, play: year(2026) })).toBe(true);
      expect(found(dawn, { [flag]: true })).toBe(true);
    }
    expect(found(dawn, { play: year(2025) })).toBe(true);
  });

  it('asks the platinum of a run on the picked platform', () => {
    expect(found(dawn, { platinum: true, platforms: ['1'] })).toBe(false);
    expect(found(dawn, { platinum: true, platforms: ['2'] })).toBe(true);
    expect(found(dawn, { platforms: ['1'] })).toBe(true);
  });

  it('asks the status of a run of the played year or the picked platform', () => {
    expect(found(dawn, { status: 'COMPLETADO', play: year(2025) })).toBe(false);
    expect(found(dawn, { status: 'ABANDONADO', play: year(2025) })).toBe(true);
    expect(found(dawn, { status: 'COMPLETADO', platforms: ['1'] })).toBe(false);
    // The postgame being played is both completed and in progress.
    expect(found(dawn, { status: 'COMPLETADO', play: year(2026) })).toBe(true);
    expect(found(dawn, { status: 'EN_CURSO', play: year(2026) })).toBe(true);
    expect(found(dawn, { status: 'EN_CURSO', play: year(2025) })).toBe(false);
    // On its own, the status is the last run's.
    expect(found(dawn, { status: 'ABANDONADO' })).toBe(false);
  });

  it('counts an online game by the achievements of its online playtime', () => {
    const online = (id: number) => ({ ...dawn, id, category: 'ONLINE', platformRefs: [PS5] }) as Game;
    expect(found(online(5), { platinum: true, play: year(2025) })).toBe(true);
    expect(found(online(6), { platinum: true, play: year(2025) })).toBe(false);
    expect(found(online(5), { platinum: true, platforms: ['1'] })).toBe(true);
    expect(found(online(6), { platinum: true, platforms: ['1'] })).toBe(false);
    expect(found(online(5), { status: 'COMPLETADO', play: year(2025) })).toBe(false);
  });

  it('keeps the game achievements when the API sends none per run', () => {
    const old = buildPlayIndex({ runs: [{ ...run({}), platinum: undefined }], onlineYears: [] });
    const query: LibraryQuery = { text: '', status: 'ALL', sort: 'name', platinum: true, play: year(2025) };
    expect(filterGames([dawn], query, old)).toHaveLength(1);
  });
});

describe('rating filter', () => {
  const base: LibraryQuery = { text: '', status: 'ALL', sort: 'recent' };

  it('keeps games whose rating is inside the range, both ends included', () => {
    expect(matchesRating(hollow, { min: 9, max: 9.5 })).toBe(true);
    expect(matchesRating(pokemon, { min: 8, max: 8 })).toBe(true);
    expect(matchesRating(celeste, { min: 9.5, max: null })).toBe(false);
    expect(matchesRating(pokemon, { min: 0, max: 7.5 })).toBe(false);
    expect(filterGames(all, { ...base, rating: { min: 9, max: null } }).map((g) => g.id)).toEqual([3, 1]);
  });

  it('leaves out unrated games only while a range is set', () => {
    expect(matchesRating(unplayed, { min: 0, max: 10 })).toBe(false);
    expect(matchesRating(unplayed, null)).toBe(true);
    expect(matchesRating(unplayed, undefined)).toBe(true);
  });

  it("uses the game's average rating when the API sends it", () => {
    expect(matchesRating({ ...pokemon, bestRating: 10, averageRating: 7 }, { min: 9, max: null })).toBe(false);
  });

  it('reads and writes the URL form, half points between 0 and 10', () => {
    expect(parseRatingRange('7-8.5')).toEqual({ min: 7, max: 8.5 });
    expect(parseRatingRange('9-')).toEqual({ min: 9, max: null });
    expect(parseRatingRange('0-5')).toEqual({ min: 0, max: 5 });
    expect(parseRatingRange('8-7')).toBeNull();
    expect(parseRatingRange('11-')).toBeNull();
    expect(parseRatingRange('7.25-8')).toBeNull();
    expect(parseRatingRange('abc')).toBeNull();
    expect(parseRatingRange(null)).toBeNull();
    expect(serializeRatingRange({ min: 7, max: 8.5 })).toBe('7-8.5');
    expect(serializeRatingRange({ min: 9, max: null })).toBe('9-');
    expect(serializeRatingRange({ min: 0, max: null })).toBeNull();
    expect(serializeRatingRange(null)).toBeNull();
  });

  it('counts as one panel filter', () => {
    expect(panelFilterCount({ rating: { min: 7, max: null } })).toBe(1);
    expect(panelFilterCount({ rating: null })).toBe(0);
  });
});

describe('reversed sort', () => {
  it('lists the fewest hours first, games without hours still last', () => {
    expect(sortGames(all, 'hours', true).map((g) => g.id)).toEqual([3, 1, 2, 4, 5]);
  });

  it('lists the worst rated first, unrated still last', () => {
    expect(sortGames(all, 'rating', true).map((g) => g.id)).toEqual([2, 3, 1, 4, 5]);
  });

  it('sorts names from Z to A', () => {
    expect(sortGames(all, 'name', true).map((g) => g.name)).toEqual([
      'Pokémon Rojo',
      'Hollow Knight',
      'Celeste',
      'Bloodborne',
      'Alan Wake',
    ]);
  });

  it('lists the oldest played first, never played still last', () => {
    expect(sortGames(all, 'recent', true).map((g) => g.id)).toEqual([1, 3, 2, 4, 5]);
  });

  it('keeps the normal order when not reversed', () => {
    expect(sortGames(all, 'hours', false)).toEqual(sortGames(all, 'hours'));
  });

  it('is applied by filterGames from the query', () => {
    const query: LibraryQuery = { text: '', status: 'ALL', sort: 'hours', reverse: true };
    expect(filterGames(all, query).map((g) => g.id)).toEqual([3, 1, 2, 4, 5]);
  });

  it('reads the URL flag', () => {
    expect(parseReverse('1')).toBe(true);
    expect(parseReverse(null)).toBe(false);
    expect(parseReverse('0')).toBe(false);
  });
});

describe('scopeToMatchedRuns', () => {
  // Like The Last of Us: a 2024 run and a 2026 replay with the platinum.
  const tlou = {
    id: 1, name: 'The Last of Us', genres: [], category: 'SINGLEPLAYER', reviewStatus: 'CONFIRMED', totalHours: 27.5,
    averageRating: 9.25, bestRating: 9.5, hasPlatinum: true, hasFullCompletion: true, lastExperienceStatus: 'COMPLETADO',
  } as unknown as Game;
  const fact = (over: object) => ({
    experienceId: 1, gameId: 1, platformId: 1, year: 2024, status: 'COMPLETADO' as const, hours: 14.5, daysToFinish: null,
    hoursByYear: [{ year: 2024, hours: 14.5 }], platinum: false, fullCompletion: false, postgame: false, rating: 9.5, ...over,
  });
  const play = buildPlayIndex({
    runs: [
      fact({}),
      fact({ experienceId: 2, year: 2026, hours: 13, hoursByYear: [{ year: 2025, hours: 1 }, { year: 2026, hours: 12 }], platinum: true, fullCompletion: true, rating: 9 }),
    ],
    onlineYears: [],
  });
  const query = (over: Partial<LibraryQuery>): LibraryQuery => ({ text: '', status: 'COMPLETADO', sort: 'name', ...over });
  const year = (y: number) => ({ year: y, days: null, runHours: null });

  it("shows the hours of the filter's year, the rating and achievements of the runs it picked", () => {
    const [card] = scopeToMatchedRuns([tlou], query({ play: year(2026) }), play);
    expect(card.totalHours).toBe(12);
    expect(card.averageRating).toBe(9);
    expect(card.bestRating).toBe(9);
    expect(card.hasPlatinum).toBe(true);

    const [older] = scopeToMatchedRuns([tlou], query({ play: year(2024) }), play);
    expect(older.totalHours).toBe(14.5);
    expect(older.averageRating).toBe(9.5);
    expect(older.hasPlatinum).toBe(false);
    expect(older.hasFullCompletion).toBe(false);
  });

  it('adds up every picked run, whole, when no year is filtered (platform only)', () => {
    const [card] = scopeToMatchedRuns([tlou], query({ status: 'ALL', platforms: ['1'] }), play);
    expect(card.totalHours).toBe(27.5);
    expect(card.averageRating).toBe(9.25);
  });

  it('leaves the game as it is without run filters, or when the API sends no play facts', () => {
    expect(scopeToMatchedRuns([tlou], query({}), play)[0]).toBe(tlou);
    expect(scopeToMatchedRuns([tlou], query({ play: year(2026) }), null)[0]).toBe(tlou);
  });

  it("keeps the game's rating when an older API sends no run ratings", () => {
    const old = buildPlayIndex({ runs: [{ ...fact({ year: 2026, hoursByYear: [{ year: 2026, hours: 14.5 }] }), rating: undefined }], onlineYears: [] });
    const [card] = scopeToMatchedRuns([tlou], query({ play: year(2026) }), old);
    expect(card.totalHours).toBe(14.5);
    expect(card.averageRating).toBe(9.25);
  });

  describe('online hours', () => {
    // Like Fortnite: most hours on PS4 (2), a few on PS5 (1), some of them in 2026.
    const fortnite = { ...tlou, id: 5, name: 'Fortnite', category: 'ONLINE', totalHours: 1420, lastExperienceStatus: null } as Game;
    // A hybrid: one PS5 run in 2026 and online play on PS5 and PS4.
    const hybrid = { ...tlou, id: 6, name: 'Black Ops', category: 'HYBRID', totalHours: 230 } as Game;
    const onlineYears = [5, 6].map((gameId) => ({
      gameId, year: 2026, platformIds: [1, 2], hours: 15, platformHours: [{ platformId: 1, hours: 11 }, { platformId: 2, hours: 4 }],
    }));
    const onlineGames = [5, 6].map((gameId) => ({
      gameId, platformIds: [1, 2], platinum: false, fullCompletion: false,
      hours: 1420, platformHours: [{ platformId: 1, hours: 37 }, { platformId: 2, hours: 1353 }],
    }));
    const runs = [fact({ gameId: 6, year: 2026, hours: 8, hoursByYear: [{ year: 2026, hours: 8 }] })];
    const online = buildPlayIndex({ runs, onlineYears, onlineGames });
    const hours = (game: Game, over: Partial<LibraryQuery>, index = online) =>
      scopeToMatchedRuns([game], query({ status: 'ALL', ...over }), index)[0].totalHours;

    it('counts only the ones of the picked platform and year', () => {
      expect(hours(fortnite, { platforms: ['1'], play: year(2026) })).toBe(11);
      expect(hours(fortnite, { platforms: ['1', '2'], play: year(2026) })).toBe(15);
      expect(hours(fortnite, { play: year(2026) })).toBe(15);
      expect(hours(fortnite, { platforms: ['1'] })).toBe(37);
      expect(hours(fortnite, {})).toBe(1420);
    });

    it("adds them to the picked runs' hours", () => {
      expect(hours(hybrid, { platforms: ['1'], play: year(2026) })).toBe(19);
      expect(hours(hybrid, { platforms: ['2'], play: year(2026) })).toBe(4);
    });

    it('leaves them out when the filters ask something online play has not', () => {
      expect(hours(hybrid, { status: 'COMPLETADO', play: year(2026) })).toBe(8);
      expect(hours(hybrid, { play: { ...year(2026), runHours: { min: 0, max: 10 } } })).toBe(8);
    });

    it('keeps the whole total when an older API sends no online hours', () => {
      const old = buildPlayIndex({ runs: [], onlineYears: [{ gameId: 5, year: 2026, platformIds: [1] }] });
      expect(hours(fortnite, { platforms: ['1'], play: year(2026) }, old)).toBe(1420);
    });
  });
});

describe('legacy ONLINE status tab', () => {
  it('is no longer a status: the URL falls back to Todos', () => {
    expect(parseStatusFilter('ONLINE')).toBe('ALL');
  });

  it('becomes the Online type filter', () => {
    expect(legacyStatusCategory('ONLINE')).toBe('ONLINE');
    expect(legacyStatusCategory('EN_CURSO')).toBeNull();
    expect(legacyStatusCategory(null)).toBeNull();
  });
});

describe('visible status tabs', () => {
  const counts = { ALL: 4, EN_CURSO: 2, COMPLETADO: 0, PROBADO: 0, ABANDONADO: 1, PENDIENTE: 1 };

  it('hides the tabs without games, but never Todos or the active one', () => {
    expect(visibleStatusTabs(LIBRARY_STATUS_FILTERS, counts, 'ALL')).toEqual(['ALL', 'EN_CURSO', 'ABANDONADO', 'PENDIENTE']);
    expect(visibleStatusTabs(LIBRARY_STATUS_FILTERS, counts, 'PROBADO')).toEqual([
      'ALL', 'EN_CURSO', 'PROBADO', 'ABANDONADO', 'PENDIENTE',
    ]);
    expect(visibleStatusTabs(LIBRARY_STATUS_FILTERS, { ...counts, ALL: 0, EN_CURSO: 0, ABANDONADO: 0, PENDIENTE: 0 }, 'ALL')).toEqual(['ALL']);
  });

  it('shows every tab while the counts are unknown', () => {
    expect(visibleStatusTabs(LIBRARY_STATUS_FILTERS, null, 'ALL')).toEqual(LIBRARY_STATUS_FILTERS);
  });
});

describe('sort direction', () => {
  it('is descending for the latest, best and longest first, ascending for A to Z, and flips when reversed', () => {
    expect(sortDirection('recent', false)).toBe('descending');
    expect(sortDirection('rating', false)).toBe('descending');
    expect(sortDirection('hours', false)).toBe('descending');
    expect(sortDirection('name', false)).toBe('ascending');
    expect(sortDirection('recent', true)).toBe('ascending');
    expect(sortDirection('name', true)).toBe('descending');
  });
});

describe('library status badge', () => {
  it('colours a run status with the status pill tones', () => {
    expect(libraryStatusBadge(game({ id: 1, name: 'A', lastExperienceStatus: 'EN_CURSO' }))).toEqual({
      label: 'status.EN_CURSO', text: 'text-brand-lighter', dot: 'bg-brand-lighter', postgame: false,
    });
    expect(libraryStatusBadge(game({ id: 1, name: 'A', lastExperienceStatus: 'COMPLETADO' }))?.text).toBe('text-success');
    expect(libraryStatusBadge(game({ id: 1, name: 'A', lastExperienceStatus: 'ABANDONADO' }))?.text).toBe('text-danger');
    expect(libraryStatusBadge(game({ id: 1, name: 'A', lastExperienceStatus: 'PROBADO' }))?.text).toBe('text-tried');
  });

  it('marks a beaten game still being played as postgame', () => {
    const badge = libraryStatusBadge(game({ id: 1, name: 'A', lastExperienceStatus: 'COMPLETADO', lastExperiencePostgame: true }));
    expect(badge?.postgame).toBe(true);
  });

  it('shows Pendiente in neutral, "Sin empezar" muted, Online for hybrids without runs, nothing for ONLINE games', () => {
    expect(libraryStatusBadge(planned)).toMatchObject({ label: 'library.backlog', text: 'text-neutral', postgame: false });
    expect(libraryStatusBadge(unplayed)).toMatchObject({ label: 'library.notStarted', text: 'text-muted', postgame: false });
    expect(libraryStatusBadge(game({ id: 2, name: 'COD', category: 'HYBRID' }))).toMatchObject({ label: 'library.online' });
    expect(libraryStatusBadge(game({ id: 3, name: 'Fortnite', category: 'ONLINE' }))).toBeNull();
  });
});
