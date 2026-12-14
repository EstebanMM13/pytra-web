import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { RatedGame, YearSummary } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { ToastService } from '../../shared/toast/toast.service';
import { StatsYearBest } from './stats-year-best';
import { yearRun as run, yearSummary as summary } from './stats-year.fixtures';

describe('Stats year best', () => {
  let chooseGoty: ReturnType<typeof vi.fn<(year: number, gameId: number | null) => Observable<YearSummary>>>;
  let toastError: ReturnType<typeof vi.fn>;

  function setup(data: YearSummary) {
    chooseGoty = vi.fn<(year: number, gameId: number | null) => Observable<YearSummary>>();
    toastError = vi.fn();
    TestBed.configureTestingModule({
      imports: [StatsYearBest],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: StatsService, useValue: { chooseGoty } },
        { provide: ToastService, useValue: { error: toastError, success: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(StatsYearBest);
    fixture.componentRef.setInput('summary', data);
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture });
  }

  const game = (gameId: number, gameName: string, totalHours: number): RatedGame => ({
    gameId,
    gameName,
    avgRating: 9,
    experienceCount: 1,
    totalHours,
    coverImageUrl: null,
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows the game of the year with its cover, linking to its game page', () => {
    const el = setup(
      summary({ goty: { gameId: 1, gameName: 'Goty', avgRating: 10, experienceCount: 1, totalHours: 40, coverImageUrl: 'goty.jpg' } }),
    );
    expect(el.querySelector('.gold-border a')!.getAttribute('href')).toBe('/games/1');
    expect(el.querySelector('.gold-border app-game-cover img')!.getAttribute('src')).toContain('goty.jpg');
  });

  it('notes a year without a game of the year', () => {
    expect(setup(summary({})).textContent).toContain('years.noGoty');
  });

  it('lists up to three surprises and disappointments, with covers looked up from the runs', () => {
    const games = [1, 2, 3, 4].map((id) => ({ gameId: id, gameName: `Game ${id}`, avgRating: 8 }));
    const el = setup(summary({ experiences: [run(1, 'Game 1', 'one.jpg')], surprises: games, disappointments: [] }));
    const surprises = [...el.querySelectorAll('.tone-edge-success a')];
    expect(surprises).toHaveLength(3);
    expect(surprises[0].querySelector('app-game-cover img')?.getAttribute('src')).toContain('one.jpg');
    expect(el.querySelector('.tone-edge-danger')!.textContent).toContain('years.noDisappointments');
  });

  it('shows no tie notice without tied games', () => {
    const el = setup(summary({ goty: game(1, 'Long', 40), gotyTies: [] }));
    expect(el.querySelector('[data-goty-tie]')).toBeNull();
  });

  it('names the tied games and lets the user pick one of them, showing the answered summary', () => {
    const el = setup(summary({ year: 2024, goty: game(1, 'Long', 40), gotyTies: [game(2, 'Short', 10)] }));
    expect(el.querySelector('[data-goty-tie]')!.textContent).toContain('years.gotyTieAuto');
    expect(el.querySelector('[data-goty-options]')).toBeNull();

    el.querySelector<HTMLButtonElement>('[data-goty-choose]')!.click();
    el.fixture.detectChanges();
    const options = [...el.querySelectorAll<HTMLButtonElement>('[data-goty-option]')];
    expect(options.map((o) => o.querySelector('.flex-1')!.textContent!.trim())).toEqual(['Long', 'Short']);
    expect(options[0].getAttribute('aria-pressed')).toBe('true');
    // Automatic pick: nothing to go back to.
    expect(el.querySelector('[data-goty-automatic]')).toBeNull();

    chooseGoty.mockReturnValue(
      of(summary({ year: 2024, goty: game(2, 'Short', 10), gotyTies: [game(1, 'Long', 40)], gotyChosen: true })),
    );
    options[1].click();
    el.fixture.detectChanges();
    expect(chooseGoty).toHaveBeenCalledWith(2024, 2);
    expect(el.querySelector('.gold-border a')!.getAttribute('href')).toBe('/games/2');
    expect(el.querySelector('[data-goty-tie]')!.textContent).toContain('years.gotyTieChosen');
    expect(el.querySelector('[data-goty-options]')).toBeNull();
  });

  it('goes back to the automatic pick, and reports a failed save keeping the GOTY', () => {
    const el = setup(summary({ year: 2024, goty: game(2, 'Short', 10), gotyTies: [game(1, 'Long', 40)], gotyChosen: true }));
    el.querySelector<HTMLButtonElement>('[data-goty-choose]')!.click();
    el.fixture.detectChanges();
    chooseGoty.mockReturnValue(of(summary({ year: 2024, goty: game(1, 'Long', 40), gotyTies: [game(2, 'Short', 10)] })));
    el.querySelector<HTMLButtonElement>('[data-goty-automatic]')!.click();
    el.fixture.detectChanges();
    expect(chooseGoty).toHaveBeenCalledWith(2024, null);
    expect(el.querySelector('.gold-border a')!.getAttribute('href')).toBe('/games/1');

    el.querySelector<HTMLButtonElement>('[data-goty-choose]')!.click();
    el.fixture.detectChanges();
    chooseGoty.mockReturnValue(throwError(() => new Error('down')));
    el.querySelectorAll<HTMLButtonElement>('[data-goty-option]')[1].click();
    el.fixture.detectChanges();
    expect(toastError).toHaveBeenCalled();
    expect(el.querySelector('.gold-border a')!.getAttribute('href')).toBe('/games/1');
  });
});
