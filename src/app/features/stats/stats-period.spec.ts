import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { StatsLayout } from './stats-layout';
import { parsePeriodYear, statsPeriod } from './stats-period';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

@Component({
  imports: [StatsLayout],
  template: `<app-stats-layout tab="habits" [period]="period" title="Title"><p data-content>{{ period.year() }}</p></app-stats-layout>`,
})
class PageStub {
  readonly period = statsPeriod();
}

describe('Stats period', () => {
  function setup(query: Record<string, string>, getYears: () => Observable<number[]> = () => of([2026, 2025, 2023])) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    const show = vi.fn();
    TestBed.configureTestingModule({
      imports: [PageStub],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value } } },
        { provide: StatsService, useValue: { getYears, getByYear: () => of([]) } },
        { provide: ToastService, useValue: { show } },
      ],
    });
    TestBed.overrideComponent(StatsLayout, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PageStub);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, show, navigate, queryParamMap };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('reads only four-digit years', () => {
    expect(parsePeriodYear('2025')).toBe(2025);
    expect(parsePeriodYear('25')).toBeNull();
    expect(parsePeriodYear('2025x')).toBeNull();
    expect(parsePeriodYear(null)).toBeNull();
  });

  it('shows all time on the period button without a year, beside the tabs in one sticky row', () => {
    const { el } = setup({});
    const button = el.querySelector('[data-stats-sticky] [data-period-button]')!;
    expect(button.getAttribute('data-period')).toBe('all');
    expect(button.closest('[data-stats-sticky] > div')!.querySelector('[data-stats-tabs]')).not.toBeNull();
    expect(el.querySelector('[data-stats-period]')).toBeNull();
    expect(el.querySelector('[data-content]')!.textContent).toBe('');
  });

  it('picks the year in the URL, the tabs keeping it', () => {
    const { el } = setup({ year: '2025' });
    expect(el.querySelector('[data-period-button]')!.getAttribute('data-period')).toBe('2025');
    expect(el.querySelector('[data-content]')!.textContent).toBe('2025');
    expect(el.querySelector('[data-stats-tab="games"]')!.getAttribute('href')).toBe('/stats/games?year=2025');
    expect(el.querySelector('[data-stats-tab="habits"]')!.getAttribute('aria-current')).toBe('true');
    // The period is said once, by the button: no pill beside the title.
    expect(el.querySelector('[data-period-pill]')).toBeNull();
  });

  it('falls back to all time with a toast on a year without data', () => {
    const { el, show, navigate } = setup({ year: '1999' });
    expect(el.querySelector('[data-content]')!.textContent).toBe('');
    expect(show).toHaveBeenCalledWith('stats.period.invalid', 'info');
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { year: null }, queryParamsHandling: 'merge', replaceUrl: true }));
  });

  it('keeps the content while the years load and all time when they fail', () => {
    const failed = setup({ year: '2025' }, () => throwError(() => new Error('down')));
    expect(failed.el.querySelector('[data-content]')!.textContent).toBe('');
  });
});
