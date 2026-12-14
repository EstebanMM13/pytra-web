import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { YearSummary } from '../../core/models/stats.model';
import { StatsYearBest } from './stats-year-best';
import { yearRun as run, yearSummary as summary } from './stats-year.fixtures';

describe('Stats year best', () => {
  function setup(data: YearSummary) {
    TestBed.configureTestingModule({ imports: [StatsYearBest], providers: [provideRouter([]), provideTranslateService()] });
    const fixture = TestBed.createComponent(StatsYearBest);
    fixture.componentRef.setInput('summary', data);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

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
});
