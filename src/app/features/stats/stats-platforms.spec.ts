import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { PlatformStats } from '../../core/models/stats.model';
import { PlatformService } from '../../core/services/platform.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsPlatforms } from './stats-platforms';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const data: PlatformStats = {
  year: null,
  unassignedOnlineHours: 5,
  platforms: [
    { platformId: 1, name: 'PS5', color: '#6b93f5', family: null, hours: 100, runHours: 90, onlineHours: 10, gameCount: 4, runCount: 5, completedRunCount: 3, triedRunCount: 1, ratedRunCount: 3, averageRating: 8 },
    { platformId: 2, name: 'Switch', color: null, family: null, hours: 50, runHours: 50, onlineHours: 0, gameCount: 2, runCount: 2, completedRunCount: 0, ratedRunCount: 0, averageRating: null },
    { platformId: 3, name: 'Wii', color: null, family: null, hours: 0, runHours: 0, onlineHours: 0, gameCount: 1, runCount: 1, completedRunCount: 0, ratedRunCount: 0, averageRating: null },
  ],
  byYear: [
    { year: 2024, totalHours: 40, unassignedOnlineHours: 0, platforms: [{ platformId: 2, name: 'Switch', color: null, hours: 40 }] },
    { year: 2025, totalHours: 0, unassignedOnlineHours: 0, platforms: [] },
    { year: 2026, totalHours: 115, unassignedOnlineHours: 5, platforms: [{ platformId: 1, name: 'PS5', color: '#6b93f5', hours: 100 }, { platformId: 2, name: 'Switch', color: null, hours: 10 }] },
  ],
};

describe('Stats platforms page', () => {
  function setup(query: Record<string, string> = {}, stats: PlatformStats = data) {
    const getByPlatform = vi.fn(() => of(stats));
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      imports: [StatsPlatforms],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } } },
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getByPlatform, getYears: () => of([2026, 2024]) } },
        // PS5 and PS4 share the family colour in the catalog: the page shades them apart.
        {
          provide: PlatformService,
          useValue: {
            platforms: () => null,
            load: () =>
              of([
                { id: 1, name: 'PS5', color: '#6b93f5', family: 'PLAYSTATION', legacyCode: 'PS5', sortOrder: 20 },
                { id: 4, name: 'PS4', color: '#6b93f5', family: 'PLAYSTATION', legacyCode: 'PS4', sortOrder: 30 },
              ]),
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsPlatforms, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsPlatforms);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, getByPlatform };
  }

  afterEach(() => TestBed.resetTestingModule());

  const platformRows = (el: HTMLElement) => el.querySelectorAll('[data-platform-list] [data-ranking-table] [data-ranking-row]');
  const hrefs = (el: HTMLElement) =>
    [...el.querySelectorAll('[data-platform-list] [data-ranking-table] a[data-row-link]')].map((a) => a.getAttribute('href'));
  const pickSort = (el: HTMLElement, fixture: { detectChanges(): void }, index: number) => {
    el.querySelector<HTMLButtonElement>('[data-ranking-sort] button')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLElement>('[data-ranking-sort] [role="option"]')[index].click();
    fixture.detectChanges();
  };

  it('tables the platforms with hours, all time by default', () => {
    const { el, getByPlatform } = setup();
    expect(getByPlatform).toHaveBeenLastCalledWith(null);
    expect(platformRows(el)).toHaveLength(2);
    expect(el.querySelector('[data-platform-list] th[data-sort-col]')!.getAttribute('data-col')).toBe('hours');
    expect([...el.querySelectorAll('[data-platform-list] th[data-col]')].map((th) => th.getAttribute('data-col'))).toEqual([
      'hours',
      'rating',
      'runs',
      'games',
    ]);
  });

  it('stacks every year with hours, newest first, linking to its summary (all time only)', () => {
    const { el } = setup();
    const links = [...el.querySelectorAll('[data-platform-years] a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/years/2026', '/years/2024']);
    expect(el.querySelectorAll('[data-platform-legend] li')).toHaveLength(2);
  });

  it('loads the period in the URL, all time without one', () => {
    expect(setup({ year: '2026' }).getByPlatform).toHaveBeenLastCalledWith(2026);
    TestBed.resetTestingModule();
    expect(setup().getByPlatform).toHaveBeenLastCalledWith(null);
  });

  it('shows the period selector and keeps it on the ranking links', () => {
    const { el } = setup({ year: '2026' });
    expect(el.querySelector('[data-stats-period]')).not.toBeNull();
    expect(el.querySelector('[data-ranking-nav] a')!.getAttribute('href')).toBe('/stats/games?year=2026');
  });

  it('links each platform to the library filtered by it, by hours, by rating or by runs', () => {
    const { el, fixture } = setup();
    expect(hrefs(el)).toEqual(['/games?platform=1&sort=hours', '/games?platform=2&sort=hours']);
    // Only PS5 has rated runs.
    pickSort(el, fixture, 1);
    expect(hrefs(el)).toEqual(['/games?platform=1&sort=rating']);
    // By runs, the Wii (no hours) gets its row too.
    pickSort(el, fixture, 2);
    expect(hrefs(el)).toEqual(['/games?platform=1&sort=hours', '/games?platform=2&sort=hours', '/games?platform=3&sort=hours']);
    expect(el.querySelector('[data-platform-list] th[data-sort-col]')!.getAttribute('data-col')).toBe('runs');
  });

  it('keeps finished and tried runs on the second line, the rating in its gold column', () => {
    const { el } = setup();
    const first = platformRows(el)[0];
    const detail = first.querySelector('[data-row-detail]')!.textContent!;
    expect(detail).toContain('stats.platforms.completed');
    expect(detail).toContain('stats.platforms.tried');
    expect(first.querySelector('[data-cell="rating"] .text-gold')!.textContent).toContain('8');
    expect(first.querySelector('[data-cell="games"]')!.textContent).toContain('4');
  });

  it('colours a platform sharing its family colour with a shade of it', () => {
    const { el } = setup();
    const dot = el.querySelector<HTMLElement>('[data-platform-list] [data-ranking-row] [data-row-dot]')!;
    // PS5 is first of its family in the catalog: it keeps a shade close to the family colour, not the neutral one.
    expect(dot.style.backgroundColor).not.toBe('');
    expect(dot.style.backgroundColor).not.toContain('platform-neutral');
  });

  it('drops the share ring hero', () => {
    const { el } = setup();
    expect(el.querySelector('[data-platform-hero]')).toBeNull();
    expect(el.querySelector('app-stats-donut')).toBeNull();
  });

  it('numbers the platform rows', () => {
    const { el } = setup();
    expect([...platformRows(el)].map((row) => row.querySelector('[data-rank]')!.textContent!.trim())).toEqual(['1', '2']);
  });
});
