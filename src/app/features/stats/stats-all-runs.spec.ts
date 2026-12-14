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

  it('asks only the first page and shows ten runs, each with its year and status, opening the run', () => {
    const server = api(12);
    const { el, names } = setup(server);
    expect(server.calls).toEqual([[0, 50, 'newest']]);
    expect(names()).toHaveLength(10);
    const first = el.querySelector('[data-run]')!;
    expect(first.getAttribute('href')).toBe('/games/1/experiences/10');
    expect(first.textContent).toContain('Run 1 · 2024');
    expect(first.querySelector('[data-run-role]')!.textContent).toContain('years.role.COMPLETED');
    expect(el.querySelector('[data-runs-toggle]')!.textContent).toContain('years.showAll');
  });

  it('reads the next page only when asked, then collapses once every run is listed', () => {
    const server = api(120);
    const { el, click, names } = setup(server);
    click('[data-runs-toggle]');
    expect(names()).toHaveLength(50);
    expect(server.calls).toHaveLength(1);
    expect(el.querySelector('[data-runs-toggle]')!.textContent).toContain('stats.games.moreRuns');
    click('[data-runs-toggle]');
    expect(server.calls.at(-1)).toEqual([1, 50, 'newest']);
    expect(names()).toHaveLength(100);
    click('[data-runs-toggle]');
    expect(names()).toHaveLength(120);
    expect(names()[119]).toBe('Game 120');
    expect(el.querySelector('[data-runs-toggle]')!.textContent).toContain('years.showLess');
    click('[data-runs-toggle]');
    expect(names()).toHaveLength(10);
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

  it('hides "show all" with ten runs or fewer and offers a retry when the list fails', () => {
    expect(setup(api(10)).el.querySelector('[data-runs-toggle]')).toBeNull();
    TestBed.resetTestingModule();
    const { el } = setup({ getRuns: () => throwError(() => new Error('down')) });
    expect(el.querySelector('app-stats-load-error')).not.toBeNull();
    expect(el.querySelector('[data-all-runs]')).toBeNull();
  });
});
