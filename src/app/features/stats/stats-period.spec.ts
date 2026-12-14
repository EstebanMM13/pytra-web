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
        { provide: StatsService, useValue: { getYears } },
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

  const chips = (el: HTMLElement) => [...el.querySelectorAll('[data-stats-period] a')];

  afterEach(() => TestBed.resetTestingModule());

  it('reads only four-digit years', () => {
    expect(parsePeriodYear('2025')).toBe(2025);
    expect(parsePeriodYear('25')).toBeNull();
    expect(parsePeriodYear('2025x')).toBeNull();
    expect(parsePeriodYear(null)).toBeNull();
  });

  it('offers all time and every year with data, newest first, all time picked without a year', () => {
    const { el } = setup({});
    expect(chips(el).map((a) => a.textContent!.trim())).toEqual(['stats.period.all', '2026', '2025', '2023']);
    expect(chips(el).map((a) => a.getAttribute('aria-current'))).toEqual(['true', null, null, null]);
    expect(el.querySelector('[data-period-pill]')!.getAttribute('data-period-pill')).toBe('all');
    expect(el.querySelector('[data-content]')!.textContent).toBe('');
  });

  it('picks the year in the URL, every chip changing only the period', () => {
    const { el } = setup({ year: '2025' });
    expect(el.querySelector('[data-stats-period] [aria-current="true"]')!.getAttribute('data-period')).toBe('2025');
    expect(el.querySelector('[data-period-pill]')!.getAttribute('data-period-pill')).toBe('2025');
    expect(el.querySelector('[data-content]')!.textContent).toBe('2025');
    // The tabs keep it.
    expect(el.querySelector('[data-stats-tab="games"]')!.getAttribute('href')).toBe('/stats/games?year=2025');
    expect(el.querySelector('[data-stats-tab="habits"]')!.getAttribute('aria-current')).toBe('true');
  });

  it('falls back to all time with a toast on a year without data', () => {
    const { el, show, navigate } = setup({ year: '1999' });
    expect(el.querySelector('[data-content]')!.textContent).toBe('');
    expect(show).toHaveBeenCalledWith('stats.period.invalid', 'info');
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { year: null }, queryParamsHandling: 'merge', replaceUrl: true }));
  });

  it('keeps a skeleton while the years load and all time alone when they fail', () => {
    const loading = setup({}, () => new Observable<number[]>());
    expect(loading.el.querySelectorAll('[data-period-skeleton]').length).toBeGreaterThan(0);
    TestBed.resetTestingModule();
    const failed = setup({}, () => throwError(() => new Error('down')));
    expect(chips(failed.el).map((a) => a.getAttribute('data-period'))).toEqual(['all']);
  });
});
