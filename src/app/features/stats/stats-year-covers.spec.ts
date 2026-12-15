import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsEras } from './stats-eras';
import { StatsGenres } from './stats-genres';
import { StatsSagas } from './stats-sagas';
import { StatsStudios } from './stats-studios';
import { yearRun, yearSummary } from './stats-year.fixtures';

const game = (id: number, totalHours: number, releaseDate: string) => ({
  id,
  name: `G${id}`,
  developer: 'Studio',
  publisher: 'Publisher',
  sagaId: 1,
  sagaName: 'Saga',
  genres: [{ id: 5, name: 'RPG' }],
  coverImageUrl: `${id}.jpg`,
  totalHours,
  releaseDate,
  experienceCount: 1,
  averageRating: 8,
  reviewStatus: 'CONFIRMED',
});

// All time the first game leads, and it is also the oldest; in 2025 only the other two were played.
const LIBRARY = [game(1, 900, '2010-01-01'), game(2, 300, '2012-01-01'), game(3, 100, '2014-01-01')];
const SUMMARY = yearSummary({
  experiences: [{ ...yearRun(2, 'G2', '2.jpg'), yearHours: 10 }],
  onlineHours: 40,
  onlineGames: [{ gameId: 3, gameName: 'G3', coverImageUrl: '3.jpg', hours: 40, dayCount: 9 }],
});

const PAGES: [string, Type<unknown>][] = [
  ['genres', StatsGenres],
  ['sagas', StatsSagas],
  ['studios', StatsStudios],
  ['eras', StatsEras],
];

describe('Covers of the collection rankings', () => {
  function setup(page: Type<unknown>, year: number | null, summary: () => Observable<unknown> = () => of(SUMMARY)) {
    const queryParamMap = of(convertToParamMap({}));
    const studio = { developer: 'Studio', gameCount: 2, hours: 50, ratedGameCount: 2, averageRating: 8 };
    const era = { gameCount: 2, hours: 50, ratedGameCount: 2, averageRating: 8 };
    TestBed.configureTestingModule({
      imports: [page],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap } },
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: GameService, useValue: { findAll: () => of(LIBRARY) } },
        {
          provide: StatsService,
          useValue: {
            getYearSummary: summary,
            getByYear: () => of([{ year: 2025, totalHours: 50 }]),
            getPlayFacts: () => of({ runs: [], onlineYears: [] }),
            getByGenre: () => of([{ genreId: 5, genreName: 'RPG', gameCount: 2, totalHours: 50 }]),
            getRatings: () => of({ byGenre: [] }),
            getCompletion: () => of({ abandonmentByGenre: [] }),
            getBySaga: () => of([{ sagaId: 1, sagaName: 'Saga', gameCount: 2, totalHours: 50 }]),
            getByDeveloper: () => of({ minRatedGames: 1, topByHours: [studio], topByRating: [studio] }),
            getByReleaseEra: () => of({ byDecade: [{ decade: 2010, ...era }], byYear: [{ year: 2012, ...era }], undatedCount: 0 }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(page);
    fixture.componentRef.setInput('year', year);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const covers = (root: Element) => [...root.querySelectorAll('app-game-cover img')].map((img) => img.getAttribute('src'));

  afterEach(() => TestBed.resetTestingModule());

  for (const [name, page] of PAGES) {
    it(`${name}: with a year, the covers are the games played in it, by their hours in it`, () => {
      const el = setup(page, 2025);
      expect(covers(el.querySelector('app-stats-cover-stack')!)).toEqual(['3.jpg', '2.jpg']);
      expect(covers(el)).not.toContain('1.jpg');
    });

    it(`${name}: all time, the covers are the whole library's`, () => {
      const summary = vi.fn(() => of(SUMMARY));
      expect(covers(setup(page, null, summary).querySelector('app-stats-cover-stack')!)).toEqual(['1.jpg', '2.jpg', '3.jpg']);
      expect(summary).not.toHaveBeenCalled();
    });

    it(`${name}: keeps the figures without covers when the year summary fails`, () => {
      const el = setup(page, 2025, () => throwError(() => new Error('down')));
      expect(covers(el)).toEqual([]);
      expect(el.querySelector('app-stats-load-error')).toBeNull();
      expect(el.textContent!.trim()).not.toBe('');
    });
  }

  it('eras: the oldest and newest releases are the ones played in the year', () => {
    const el = setup(StatsEras, 2025);
    expect(el.textContent).toContain('G2');
    expect(el.textContent).not.toContain('G1');
  });
});
