import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { LibraryLongestPending } from './library-longest-pending';

const PENDING = [
  // Announced, no runs yet: pending since it was added.
  { gameId: 6, gameName: 'GTA VI', experienceId: null, runLabel: null, pendingSince: '2023-12-05T08:00:00' },
  { gameId: 4, gameName: 'Persona 5', experienceId: 41, runLabel: null, pendingSince: '2024-03-05T08:00:00' },
];

describe('Longest pending games', () => {
  function setup(rankings: () => Observable<unknown>) {
    TestBed.configureTestingModule({
      imports: [LibraryLongestPending],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: GameService, useValue: { findAll: () => of([]) } },
        { provide: StatsService, useValue: { getGameRankings: rankings } },
      ],
    });
    const fixture = TestBed.createComponent(LibraryLongestPending);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('lists the games waiting longest with their date and days, opening each game', () => {
    const el = setup(() => of({ longestPending: PENDING }));
    const rows = [...el.querySelectorAll('[data-bar-row]')].map((r) => r.textContent!);
    expect(rows).toEqual([expect.stringContaining('GTA VI'), expect.stringContaining('Persona 5')]);
    expect(rows[0]).toContain('library.longestPending.since');
    expect(rows[0]).toContain('stats.days');
    expect([...el.querySelectorAll('[data-bar-link]')].map((a) => a.getAttribute('href'))).toEqual(['/games/6', '/games/4']);
  });

  it('shows nothing without pending games or when they fail to load', () => {
    expect(setup(() => of({ longestPending: [] })).querySelector('section')).toBeNull();
    TestBed.resetTestingModule();
    expect(setup(() => throwError(() => new Error('down'))).querySelector('section')).toBeNull();
  });
});
