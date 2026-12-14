import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsActivity } from './stats-activity';
import { StatsHabits } from './stats-habits';
import { StatsHabitsPage } from './stats-habits-page';
import { StatsLayout } from './stats-layout';
import { StatsMonthHours } from './stats-month-hours';
import { StatsRatings } from './stats-ratings';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

@Component({ selector: 'app-stats-activity', template: `<span data-stub="app-stats-activity" [attr.data-year]="year() ?? 'all'"></span><ng-content />` })
class StatsActivityStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-habits', template: `<span data-stub="app-stats-habits" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsHabitsStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-ratings', template: `<span data-stub="app-stats-ratings" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsRatingsStub {
  readonly year = input<number | null>(null);
}

@Component({ selector: 'app-stats-month-hours', template: `<span data-stub="app-stats-month-hours" [attr.data-year]="year() ?? 'all'"></span>` })
class StatsMonthHoursStub {
  readonly year = input<number | null>(null);
}

describe('Stats habits page', () => {
  function setup(query: Record<string, string> = {}, fragment: string | null = null) {
    const queryParamMap = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      imports: [StatsHabitsPage],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { queryParamMap, snapshot: { queryParamMap: queryParamMap.value, fragment } } },
        { provide: StatsService, useValue: { getByYear: () => of([]), getYears: () => of([2026, 2024]) } },
      ],
    });
    TestBed.overrideComponent(StatsLayout, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    TestBed.overrideComponent(StatsHabitsPage, {
      remove: { imports: [StatsActivity, StatsHabits, StatsRatings, StatsMonthHours] },
      add: {
        imports: [StatsActivityStub, StatsHabitsStub, StatsRatingsStub, StatsMonthHoursStub],
      },
    });
    const fixture = TestBed.createComponent(StatsHabitsPage);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const years = (el: HTMLElement) =>
    Object.fromEntries([...el.querySelectorAll('[data-stub]')].map((s) => [s.getAttribute('data-stub'), s.getAttribute('data-year')]));

  afterEach(() => TestBed.resetTestingModule());

  it('stacks the activity, how you play and how you rate as anchored sections, in the habits tab', () => {
    const el = setup();
    expect([...el.querySelectorAll('[data-habits-section]')].map((s) => s.id)).toEqual(['activity', 'play', 'ratings']);
    expect([...el.querySelectorAll('[data-subnav] a')].map((a) => a.getAttribute('href'))).toEqual(['/#activity', '/#play', '/#ratings']);
    expect(el.querySelector('[data-subnav] [aria-current]')!.getAttribute('data-subnav-item')).toBe('activity');
    expect(el.querySelector('[data-stats-tab="habits"]')!.getAttribute('aria-current')).toBe('true');
  });

  it('shows all time without hours per month, the activity marked as the last 12 months', () => {
    const el = setup();
    expect(years(el)).toEqual({ 'app-stats-activity': 'all', 'app-stats-habits': 'all', 'app-stats-ratings': 'all' });
    expect(el.querySelector('[data-activity-recent]')!.textContent!.trim()).toBe('stats.activity.recent.label');
  });

  it('gives every section the picked year, with its hours per month', () => {
    const el = setup({ year: '2024' });
    expect(years(el)).toEqual({
      'app-stats-activity': '2024',
      'app-stats-month-hours': '2024',
      'app-stats-habits': '2024',
      'app-stats-ratings': '2024',
    });
    expect(el.querySelector('[data-activity-recent]')).toBeNull();
  });

  it('marks the section of the URL anchor', () => {
    const el = setup({}, 'ratings');
    expect(el.querySelector('[data-subnav] [aria-current]')!.getAttribute('data-subnav-item')).toBe('ratings');
  });
});
