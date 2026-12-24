import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { RunListItem, RunListOrder, RunListPage } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsAllRuns } from './stats-all-runs';

function item(id: number, overrides: Partial<RunListItem> = {}): RunListItem {
  return {
    experienceId: id * 10,
    gameId: id,
    gameName: `Game ${id}`,
    coverImageUrl: null,
    runLabel: 'Run 1',
    status: 'COMPLETADO',
    hours: 10,
    rating: null,
    platinum: false,
    fullCompletion: false,
    postgame: false,
    startDate: '2024-01-01',
    endDate: null,
    year: null,
    ...overrides,
  };
}

/** A user with `total` runs, served by pages like the API. */
function api(total: number) {
  const calls: [number, number, RunListOrder][] = [];
  const all = Array.from({ length: total }, (_, i) => item(i + 1));
  const getRuns = (page: number, size: number, order: RunListOrder): Observable<RunListPage> => {
    calls.push([page, size, order]);
    const runs = order === 'newest' ? all : [...all].reverse();
    return of({ items: runs.slice(page * size, page * size + size), total, page, size });
  };
  return { calls, getRuns };
}

describe('Stats all runs', () => {
  const saved$ = new Subject<void>();

  function setup(stats: Pick<StatsService, 'getRuns'>) {
    TestBed.configureTestingModule({
      imports: [StatsAllRuns],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$ } },
        { provide: StatsService, useValue: stats },
      ],
    });
    const fixture = TestBed.createComponent(StatsAllRuns);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (selector: string) => {
      el.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();
    };
    const names = () => [...el.querySelectorAll('[data-run]')].map((r) => r.textContent!.match(/Game \d+/)![0]);
    return { fixture, el, click, names };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('asks the first page and lists it inside the card, each run with its year and status, opening the run', () => {
    const server = api(12);
    const { el, names } = setup(server);
    expect(server.calls).toEqual([[0, 50, 'newest']]);
    expect(names()).toHaveLength(12);
    expect(el.querySelector('[data-runs-list]')!.classList).toContain('card-scroll');
    const first = el.querySelector('[data-run]')!;
    expect(first.getAttribute('href')).toBe('/games/1/experiences/10');
    expect(first.textContent).toContain('Run 1 · 2024');
    expect(first.querySelector('[data-run-role]')!.textContent).toContain('years.role.COMPLETED');
  });

  it('reads the next pages near the end of the scroll until every run is listed', () => {
    const server = api(120);
    const { el, names, fixture } = setup(server);
    const list = el.querySelector<HTMLElement>('[data-runs-list]')!;
    Object.defineProperties(list, { scrollHeight: { value: 4000 }, clientHeight: { value: 400 } });
    const scroll = (top: number) => {
      list.scrollTop = top;
      list.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
    };
    scroll(500);
    expect(server.calls).toHaveLength(1);
    scroll(3200);
    expect(server.calls.at(-1)).toEqual([1, 50, 'newest']);
    expect(names()).toHaveLength(100);
    scroll(3200);
    expect(names()).toHaveLength(120);
    expect(names()[119]).toBe('Game 120');
    scroll(3600);
    expect(server.calls).toHaveLength(3);
  });

  it('flips to oldest first from the first page and reloads after a run is saved', () => {
    const server = api(3);
    const { click, names, fixture } = setup(server);
    expect(names()).toEqual(['Game 1', 'Game 2', 'Game 3']);
    click('[data-run-order]');
    expect(server.calls.at(-1)).toEqual([0, 50, 'oldest']);
    expect(names()).toEqual(['Game 3', 'Game 2', 'Game 1']);
    saved$.next();
    TestBed.tick();
    fixture.detectChanges();
    expect(server.calls).toHaveLength(3);
  });

  it('offers a retry when the list fails', () => {
    const { el } = setup({ getRuns: () => throwError(() => new Error('down')) });
    expect(el.querySelector('app-stats-load-error')).not.toBeNull();
    expect(el.querySelector('[data-all-runs]')).toBeNull();
  });
});
