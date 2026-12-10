import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { StatsPageHeader } from './stats-page-header';
import { parsePeriod } from './stats-period';
import { StatsTabs } from './stats-tabs';

@Component({
  imports: [StatsTabs, StatsPageHeader],
  template: `<app-stats-tabs active="style" /><app-stats-page-header period />`,
})
class Host {}

describe('stats period', () => {
  function setup(query: Record<string, string> = {}) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap } },
        { provide: StatsService, useValue: { getYears: () => of([2022, 2026, 2025, 2024, 2023]) } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, navigate };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('reads a year from the URL, anything else is all time', () => {
    expect(parsePeriod('2025')).toBe(2025);
    expect(parsePeriod(null)).toBeNull();
    expect(parsePeriod('all')).toBeNull();
    expect(parsePeriod('25')).toBeNull();
  });

  it('shows three tabs, the current one marked, keeping the period in their links', () => {
    const { el } = setup({ year: '2025' });
    const tabs = [...el.querySelectorAll('[data-stats-tab]')];
    expect(tabs.map((a) => a.getAttribute('data-stats-tab'))).toEqual([
      'summary',
      'rankings',
      'style',
    ]);
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual([
      '/stats?year=2025',
      '/stats/games?year=2025',
      '/stats/style?year=2025',
    ]);
    expect(tabs.map((a) => a.getAttribute('aria-current'))).toEqual([null, null, 'page']);
  });

  it('links the tabs without a period for all time', () => {
    const { el } = setup();
    expect(el.querySelector('[data-stats-tab="style"]')!.getAttribute('href')).toBe('/stats/style');
  });

  it('titles every page "Statistics", without the old eyebrow', () => {
    const { el } = setup();
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('stats.title');
    expect(el.querySelector('[data-stats-eyebrow]')).toBeNull();
  });

  it('offers all time and the last three years, the older ones under "More"', () => {
    const { el } = setup({ year: '2026' });
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-period]')];
    expect(buttons.map((b) => b.getAttribute('data-period'))).toEqual([
      'all',
      '2026',
      '2025',
      '2024',
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(el.querySelector('[data-period-more]')).not.toBeNull();
  });

  it('writes the picked period to the URL, and removes it for all time', () => {
    const { el, navigate } = setup({ year: '2026' });
    el.querySelector<HTMLButtonElement>('[data-period="2025"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { year: 2025 }, replaceUrl: true }),
    );
    el.querySelector<HTMLButtonElement>('[data-period="all"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { year: null } }),
    );
  });
});
