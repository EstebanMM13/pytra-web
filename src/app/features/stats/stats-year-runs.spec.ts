import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { YearExperience, YearSummary } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsYearRuns } from './stats-year-runs';
import { yearRun as run, yearSummary as summary } from './stats-year.fixtures';

describe('Stats year runs', () => {
  function setup(data: YearSummary) {
    TestBed.configureTestingModule({
      imports: [StatsYearRuns],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getYearSummary: () => of(data) } },
      ],
    });
    const fixture = TestBed.createComponent(StatsYearRuns);
    fixture.componentRef.setInput('year', data.year);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture });
  }

  afterEach(() => TestBed.resetTestingModule());

  it('titles the list with the year and shows each run with its cover, opening the run', () => {
    const el = setup(summary({ experiences: [run(1, 'Hades', 'hades.jpg')] }));
    expect(el.querySelector('[data-year-runs]')!.textContent).toContain('stats.games.yearRuns');
    const rows = el.querySelectorAll('[data-year-run]');
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute('href')).toBe('/games/1/experiences/10');
    expect(rows[0].querySelector('img[src="hades.jpg"]')).not.toBeNull();
  });

  it("tags each run with what it was in the year and shows that year's hours with the total", () => {
    const postgame = { ...run(1, 'Silksong', null), yearRole: 'POSTGAME', yearHours: 9.62, hours: 40 } as YearExperience;
    const credits = { ...run(2, 'Hades', null), yearRole: 'COMPLETED', yearHours: 20, hours: 20 } as YearExperience;
    const [first, second] = [...setup(summary({ experiences: [postgame, credits] })).querySelectorAll('[data-year-run]')];
    expect(first.querySelector('[data-year-role]')!.textContent).toContain('years.role.POSTGAME');
    expect(first.textContent).toContain('years.ofTotal');
    expect(second.querySelector('[data-year-role]')!.textContent).toContain('years.role.COMPLETED');
    expect(second.textContent).not.toContain('years.ofTotal');
  });

  it('lists the runs oldest first, newest first on demand, ten until "show all"', () => {
    const dated = (id: number, name: string, startDate: string | null, endDate: string | null) =>
      ({ ...run(id, name, null), startDate, endDate }) as YearExperience;
    const el = setup(
      summary({
        experiences: [
          dated(1, 'Saros', '2025-10-01', '2025-11-02'),
          // Carried over from 2024: it counts from January 1st.
          dated(2, 'Silksong', '2024-12-20', '2025-02-01'),
          dated(3, 'Hades', '2025-03-10', null),
        ],
      }),
    );
    const names = () => [...el.querySelectorAll('[data-year-run]')].map((r) => r.textContent!.match(/Saros|Silksong|Hades/)![0]);
    expect(names()).toEqual(['Silksong', 'Hades', 'Saros']);
    el.querySelector<HTMLButtonElement>('[data-run-order]')!.click();
    el.fixture.detectChanges();
    expect(names()).toEqual(['Saros', 'Hades', 'Silksong']);

    TestBed.resetTestingModule();
    const many = setup(summary({ experiences: Array.from({ length: 12 }, (_, i) => run(i + 1, `Game ${i + 1}`, null)) }));
    expect(many.querySelectorAll('[data-year-run]')).toHaveLength(10);
    // In the page's flow: no box with its own scroll.
    expect(many.querySelector('[data-year-runs] .scroll-list, [data-year-runs] [class*="max-h-"]')).toBeNull();
    expect(many.querySelector('[data-runs-toggle]')!.getAttribute('aria-expanded')).toBe('false');
    [...many.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('years.showAll'))!.click();
    many.fixture.detectChanges();
    expect(many.querySelectorAll('[data-year-run]')).toHaveLength(12);
  });
});
