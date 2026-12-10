import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { ReleaseEraStats } from '../../core/models/stats.model';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsEras } from './stats-eras';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const eras: ReleaseEraStats = {
  byDecade: [
    { decade: 1980, gameCount: 0, hours: 0, ratedGameCount: 0, averageRating: null },
    { decade: 1990, gameCount: 2, hours: 40, ratedGameCount: 1, averageRating: 9 },
    { decade: 2000, gameCount: 0, hours: 0, ratedGameCount: 0, averageRating: null },
    { decade: 2010, gameCount: 5, hours: 200, ratedGameCount: 4, averageRating: 8 },
  ],
  byYear: [
    { year: 1998, gameCount: 2, hours: 40, ratedGameCount: 1, averageRating: 9 },
    { year: 2015, gameCount: 5, hours: 200, ratedGameCount: 4, averageRating: 8 },
  ],
  undatedGameCount: 3,
};

const library = [
  { id: 1, name: 'Witcher 3', releaseDate: '2015-05-19', coverImageUrl: 'w3.jpg', totalHours: 150, experienceCount: 1 },
  { id: 2, name: 'Half-Life', releaseDate: '1998-11-19', coverImageUrl: 'hl.jpg', totalHours: 20, experienceCount: 1 },
];

describe('Stats eras page', () => {
  function setup() {
    const queryParamMap = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [StatsEras],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } } },
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: GameService, useValue: { findAll: () => of(library) } },
        { provide: StatsService, useValue: { getByReleaseEra: () => of(eras), getYears: () => of([]) } },
      ],
    });
    TestBed.overrideComponent(StatsEras, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsEras);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture });
  }

  afterEach(() => TestBed.resetTestingModule());

  const decades = (el: HTMLElement) =>
    [...el.querySelectorAll('[data-decade-list] [data-ranking-table] a[data-row-link]')].map((a) => a.getAttribute('href'));
  const pickSort = (el: HTMLElement & { fixture: { detectChanges(): void } }, index: number) => {
    el.querySelector<HTMLButtonElement>('[data-ranking-sort] button')!.click();
    el.fixture.detectChanges();
    el.querySelectorAll<HTMLElement>('[data-ranking-sort] [role="option"]')[index].click();
    el.fixture.detectChanges();
  };

  it('drops the spotlight, the callouts and the decades histogram', () => {
    const el = setup();
    expect(el.querySelector('[data-top-decade]')).toBeNull();
    expect(el.querySelector('[data-era-callouts]')).toBeNull();
    expect(el.querySelector('[data-decades]')).toBeNull();
  });

  it('tables the decades with games by hours, by rating or by games', () => {
    const el = setup();
    // Empty decades get no row.
    expect(decades(el)).toEqual(['/games?decade=2010&sort=hours', '/games?decade=1990&sort=hours']);
    expect(el.querySelector('[data-decade-list] th[data-sort-col]')!.getAttribute('data-col')).toBe('hours');
    // By rating, only the decades with enough rated games.
    pickSort(el, 1);
    expect(decades(el)).toEqual(['/games?decade=2010&sort=rating']);
    expect(el.querySelector('[data-threshold]')).not.toBeNull();
    pickSort(el, 2);
    expect(decades(el)).toEqual(['/games?decade=2010&sort=hours', '/games?decade=1990&sort=hours']);
    expect(el.querySelector('[data-decade-list] th[data-sort-col]')!.getAttribute('data-col')).toBe('games');
  });

  it('ranks the release years by hours, each opening the library on that year', () => {
    const el = setup();
    const rows = el.querySelectorAll('[data-release-years] [data-ranking-table] [data-ranking-row]');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-rank]')!.textContent!.trim()).toBe('1');
    expect(rows[0].querySelector('app-game-cover')).not.toBeNull();
    // A release year opens the library on that year alone, not its whole decade.
    expect(rows[0].querySelector('a[data-row-link]')!.getAttribute('href')).toBe('/games?released=2015&sort=hours');
  });
});
