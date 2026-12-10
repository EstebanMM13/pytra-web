import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { GameService } from '../../core/services/game.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsSagas } from './stats-sagas';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const game = (id: number, sagaId: number, hours: number, rating: number) => ({
  id,
  name: `G${id}`,
  sagaId,
  sagaName: `Saga ${sagaId}`,
  coverImageUrl: `${id}.jpg`,
  totalHours: hours,
  experienceCount: 1,
  bestRating: rating,
  averageRating: rating,
  reviewStatus: 'CONFIRMED',
  releaseDate: null,
  lastPlayedYear: 2020 + id,
});

describe('Stats sagas ranking', () => {
  function setup(findAll: () => Observable<unknown> = () => of([game(1, 1, 100, 7), game(2, 2, 30, 9)])) {
    TestBed.configureTestingModule({
      imports: [StatsSagas],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: GameService, useValue: { findAll } },
      ],
    });
    TestBed.overrideComponent(StatsSagas, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const fixture = TestBed.createComponent(StatsSagas);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('tables the sagas by hours, by rating or by the last year played, from one "sort by" dropdown', () => {
    const { el, fixture } = setup();
    const links = () => [...el.querySelectorAll('[data-saga-list] [data-ranking-table] a[data-row-link]')].map((a) => a.getAttribute('href'));
    const sortCol = () => el.querySelector('[data-saga-list] th[data-sort-col]')!.getAttribute('data-col');
    const pick = (index: number) => {
      el.querySelector<HTMLButtonElement>('[data-ranking-sort] button')!.click();
      fixture.detectChanges();
      el.querySelectorAll<HTMLElement>('[data-ranking-sort] [role="option"]')[index].click();
      fixture.detectChanges();
    };
    expect(links()).toEqual(['/sagas/1', '/sagas/2']);
    expect(sortCol()).toBe('hours');

    pick(1);
    expect(links()).toEqual(['/sagas/2', '/sagas/1']);
    expect(sortCol()).toBe('rating');

    pick(2);
    expect(links()).toEqual(['/sagas/2', '/sagas/1']);
    expect(sortCol()).toBe('last');
    expect(el.querySelector('[data-saga-list] [data-ranking-row] [data-cell="last"]')!.textContent).toContain('2022');
  });

  it('drops the spotlight: the table is the whole page', () => {
    const el = setup().el;
    expect(el.querySelector('[data-top-saga]')).toBeNull();
    expect(el.querySelector('[data-saga-list] [data-row-detail]')!.textContent).toContain('stats.sagas.played');
  });

  it('links to the sagas in the library, where they are managed', () => {
    expect(setup().el.querySelector('[data-manage-sagas] [data-section-link]')!.getAttribute('href')).toBe('/sagas');
  });

  it('shows the load error when the library fails, and the empty state without sagas', () => {
    expect(setup(() => throwError(() => new Error('down'))).el.querySelector('app-stats-load-error')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup(() => of([])).el.querySelector('[data-sagas-empty]')).not.toBeNull();
  });
});
