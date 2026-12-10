import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { DeveloperStats } from '../../core/models/stats.model';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsStudios } from './stats-studios';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const developers: DeveloperStats = {
  minRatedGames: 2,
  topByHours: [
    { developer: 'FromSoftware', gameCount: 4, hours: 300, ratedGameCount: 4, averageRating: 9.2 },
    { developer: 'Nintendo EPD', gameCount: 3, hours: 120, ratedGameCount: 1, averageRating: 8 },
  ],
  topByRating: [{ developer: 'FromSoftware', gameCount: 4, hours: 300, ratedGameCount: 4, averageRating: 9.2 }],
};

const publishers: DeveloperStats = {
  minRatedGames: 2,
  topByHours: [{ developer: 'Bandai Namco', gameCount: 2, hours: 300, ratedGameCount: 2, averageRating: 9 }],
  topByRating: [],
};

describe('Stats studios page', () => {
  function setup(params: Record<string, string> = {}) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [StatsStudios],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } } },
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        {
          provide: GameService,
          useValue: {
            findAll: () =>
              of([
                { id: 1, name: 'Elden Ring', developer: 'FromSoftware', coverImageUrl: 'er.jpg', totalHours: 200 },
                { id: 2, name: 'Sekiro', developer: 'FromSoftware', publisher: 'Bandai Namco', coverImageUrl: 'sk.jpg', totalHours: 100 },
              ]),
          },
        },
        {
          provide: StatsService,
          useValue: { getByDeveloper: () => of(developers), getByPublisher: () => of(publishers), getYears: () => of([]) },
        },
      ],
    });
    TestBed.overrideComponent(StatsStudios, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsStudios);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, queryParamMap };
  }

  afterEach(() => TestBed.resetTestingModule());

  const rows = (el: HTMLElement) => el.querySelectorAll('[data-developers] [data-ranking-table] [data-ranking-row]');
  const pickSort = (el: HTMLElement, fixture: { detectChanges(): void }, index: number) => {
    el.querySelector<HTMLButtonElement>('[data-ranking-sort] button')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLElement>('[data-ranking-sort] [role="option"]')[index].click();
    fixture.detectChanges();
  };

  it('tables studios by hours, and by rating with the minimum-games note', () => {
    const { fixture, el } = setup();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('[data-threshold]')).toBeNull();
    expect(el.querySelector('[data-developers] th[data-sort-col]')!.getAttribute('data-col')).toBe('hours');

    pickSort(el, fixture, 1);
    expect(rows(el)).toHaveLength(1);
    expect(el.querySelector('[data-threshold]')).not.toBeNull();
    expect(el.querySelector('[data-developers] th[data-sort-col]')!.getAttribute('data-col')).toBe('rating');
    expect(rows(el)[0].querySelector('[data-cell="rating"] .text-gold')!.textContent).toContain('9,20');
  });

  it('drops the hero: each row has its most played game\'s cover and figures', () => {
    const { el } = setup();
    expect(el.querySelector('[data-top-studio]')).toBeNull();
    const first = rows(el)[0];
    expect(first.querySelector('app-game-cover')).not.toBeNull();
    expect(first.querySelector('[data-cell="games"]')!.textContent).toContain('4');
  });

  it('opens a studio page from its row', () => {
    const { el } = setup();
    expect(el.querySelector('[data-developers] a[data-row-link]')!.getAttribute('href')).toBe('/stats/studio?name=FromSoftware');
  });

  it('switches to publishers from the selector, keeping the choice in the URL', () => {
    const { fixture, el, queryParamMap } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const kinds = el.querySelectorAll<HTMLButtonElement>('[data-studio-kind] button');
    expect(kinds[0].getAttribute('aria-pressed')).toBe('true');
    kinds[1].click();
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { by: 'publisher' }, replaceUrl: true }));

    queryParamMap.next(convertToParamMap({ by: 'publisher' }));
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    expect(el.textContent).toContain('stats.studios.publishers');
    expect([...rows(el)].map((r) => r.textContent)).toEqual([expect.stringContaining('Bandai Namco')]);
    expect(el.querySelector('[data-developers] a[data-row-link]')!.getAttribute('href')).toBe('/stats/studio?name=Bandai%20Namco&by=publisher');
    // The publisher's games' covers from the library.
    expect(rows(el)[0].querySelector('app-game-cover')).not.toBeNull();
  });

  it('opens on publishers when the URL asks for them', () => {
    const { el } = setup({ by: 'publisher' });
    expect(rows(el)[0].querySelector('[data-row-name]')!.textContent!.trim()).toBe('Bandai Namco');
    expect(el.querySelectorAll<HTMLButtonElement>('[data-studio-kind] button')[1].getAttribute('aria-pressed')).toBe('true');
  });
});
