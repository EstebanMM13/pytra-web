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

  it('ranks the sagas by hours or by rating, the first one as the spotlight', () => {
    const { el, fixture } = setup();
    const links = () => [...el.querySelectorAll('[data-saga-list] a[data-bar-link]')].map((a) => a.getAttribute('href'));
    const top = () => el.querySelector('[data-top-saga] [data-spotlight-name]')!.textContent!.trim();
    expect(links()).toEqual(['/sagas/1', '/sagas/2']);
    expect(top()).toBe('Saga 1');

    el.querySelectorAll<HTMLButtonElement>('[data-ranking] button')[1].click();
    fixture.detectChanges();
    expect(links()).toEqual(['/sagas/2', '/sagas/1']);
    expect(top()).toBe('Saga 2');
  });

  it('links to the sagas in the library, where they are managed', () => {
    expect(setup().el.querySelector('[data-manage-sagas]')!.getAttribute('href')).toBe('/sagas');
  });

  it('shows the load error when the library fails, and the empty state without sagas', () => {
    expect(setup(() => throwError(() => new Error('down'))).el.querySelector('app-stats-load-error')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup(() => of([])).el.querySelector('[data-sagas-empty]')).not.toBeNull();
  });
});
