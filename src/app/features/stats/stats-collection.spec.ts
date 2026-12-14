import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsCollection } from './stats-collection';
import { StatsEras } from './stats-eras';
import { StatsGenres } from './stats-genres';
import { StatsLayout } from './stats-layout';
import { StatsPlatforms } from './stats-platforms';
import { StatsSagas } from './stats-sagas';
import { StatsStudios } from './stats-studios';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

@Component({ selector: 'app-stats-sagas', template: `<span data-stub="app-stats-sagas" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsSagasStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-genres', template: `<span data-stub="app-stats-genres" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsGenresStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-platforms', template: `<span data-stub="app-stats-platforms" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsPlatformsStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-studios', template: `<span data-stub="app-stats-studios" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsStudiosStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-eras', template: `<span data-stub="app-stats-eras" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsErasStub {
  readonly year = input<number | null>(null);
}

describe('Stats collection page', () => {
  function setup(kind: string, query: Record<string, string> = {}) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    const paramMap = new BehaviorSubject(convertToParamMap({ kind }));
    TestBed.configureTestingModule({
      imports: [StatsCollection],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap, paramMap, snapshot: { queryParamMap: queryParamMap.value, paramMap: paramMap.value } },
        },
        { provide: StatsService, useValue: { getYears: () => of([2026, 2024]) } },
      ],
    });
    TestBed.overrideComponent(StatsLayout, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    TestBed.overrideComponent(StatsCollection, {
      remove: { imports: [StatsSagas, StatsGenres, StatsPlatforms, StatsStudios, StatsEras] },
      add: {
        imports: [StatsSagasStub, StatsGenresStub, StatsPlatformsStub, StatsStudiosStub, StatsErasStub],
      },
    });
    const fixture = TestBed.createComponent(StatsCollection);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows the section of the URL, in the collection tab, with every section one link away', () => {
    const el = setup('genres');
    expect([...el.querySelectorAll('[data-stub]')].map((s) => s.getAttribute('data-stub'))).toEqual(['app-stats-genres']);
    expect([...el.querySelectorAll('[data-subnav] a')].map((a) => a.getAttribute('href'))).toEqual(
      ['sagas', 'genres', 'platforms', 'studios', 'eras'].map((k) => `/stats/collection/${k}`),
    );
    expect(el.querySelector('[data-subnav] [aria-current="page"]')!.getAttribute('data-subnav-item')).toBe('genres');
    expect(el.querySelector('[data-stats-tab="collection"]')!.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('h1')!.textContent).toContain('stats.genres.heading.lead');
  });

  it('gives the section the picked year, noting the sections that are all time only', () => {
    const genres = setup('genres', { year: '2024' });
    expect(genres.querySelector('[data-stub]')!.getAttribute('data-year')).toBe('2024');
    expect(genres.querySelector('[data-subnav-item="eras"]')!.getAttribute('href')).toBe('/stats/collection/eras?year=2024');
    expect(genres.querySelector('[data-all-time-only]')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup('platforms', { year: '2024' }).querySelector('[data-all-time-only]')).toBeNull();
    TestBed.resetTestingModule();
    expect(setup('genres').querySelector('[data-all-time-only]')).toBeNull();
  });
});
