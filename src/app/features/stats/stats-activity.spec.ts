import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { ActivityStats } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsActivity } from './stats-activity';

function activity(partial: Partial<ActivityStats> = {}): ActivityStats {
  return {
    year: 2026,
    totalHours: 10,
    activeDays: 2,
    days: [
      { date: '2026-03-02', hours: 4, gameCount: 1 },
      { date: '2026-03-03', hours: 6, gameCount: 2 },
    ],
    currentStreak: { length: 0, startDate: null, endDate: null },
    longestStreak: { length: 2, startDate: '2026-03-02', endDate: '2026-03-03' },
    weekdays: Array.from({ length: 7 }, (_, i) => ({ dayOfWeek: i + 1, name: 'X', daysPlayed: i < 2 ? 1 : 0, hours: i === 0 ? 4 : i === 1 ? 6 : 0 })),
    ...partial,
  };
}

describe('Stats activity block', () => {
  function setup(data: ActivityStats, year: number | null = 2026) {
    const getActivity = vi.fn(() => of(data));
    const getRecentActivity = vi.fn(() => of(data));
    TestBed.configureTestingModule({
      imports: [StatsActivity],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getActivity, getRecentActivity } },
      ],
    });
    const fixture = TestBed.createComponent(StatsActivity);
    fixture.componentRef.setInput('year', year);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, getActivity, getRecentActivity };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('draws every day of the year twice (phone halves and the md+ strip), played days coloured', () => {
    const { el } = setup(activity());
    const cells = el.querySelectorAll('[data-heat-cell]');
    expect(cells).toHaveLength(365 * 2);
    // Two played days, in both layouts.
    expect([...cells].filter((c) => !c.className.includes('bg-hover/50'))).toHaveLength(4);
  });

  it('asks the API for the year it is given', () => {
    const { getActivity } = setup(activity({ year: 2025 }), 2025);
    expect(getActivity).toHaveBeenLastCalledWith(2025);
  });

  it('asks for the last 12 months without a year and draws them, the live streak shown', () => {
    const today = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1)).toISOString().slice(0, 10);
    const { el, getActivity, getRecentActivity } = setup(
      activity({ year: Number(today.slice(0, 4)), from, to: today, days: [{ date: today, hours: 2, gameCount: 1 }] }),
      null,
    );
    expect(getRecentActivity).toHaveBeenCalled();
    expect(getActivity).not.toHaveBeenCalled();
    const dates = [...el.querySelectorAll<HTMLElement>('[data-activity-hero] .hidden [data-heat-cell]')].map((c) => c.title);
    expect(dates.length).toBeGreaterThan(330);
    expect(el.querySelector('[data-current-streak]')).not.toBeNull();
    expect(el.querySelector('[data-year-streak]')!.textContent).toContain('stats.activity.recent.streak');
    expect(el.querySelector('[data-record-day]')).not.toBeNull();
    // No month card beside the weekdays: they take the whole row.
    expect(el.querySelector('[data-activity-spread]')!.className).not.toContain('lg:grid-cols-');
  });

  it('says "last 12 months" when they have no play days', () => {
    const { el } = setup(activity({ activeDays: 0, days: [] }), null);
    expect(el.querySelector('[data-activity-empty]')!.textContent).toContain('stats.activity.recent.emptyTitle');
  });

  it('points to the diary when the year has no play days', () => {
    const { el } = setup(activity({ activeDays: 0, days: [] }));
    const empty = el.querySelector('[data-activity-empty]')!;
    expect(empty.querySelector('a')!.getAttribute('href')).toBe('/diary');
    expect(el.querySelector('[data-heat-cell]')).toBeNull();
  });

  it('reads a tapped day out with a diary link, and opens it on a second tap', () => {
    const { fixture, el } = setup(activity());
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const cell = el.querySelector<HTMLElement>('[data-heat-cell]')!;
    cell.click();
    fixture.detectChanges();
    // Phones have no hover title: the readout and the link are the cue.
    expect(el.querySelector('[data-picked-day]')!.textContent).toContain('stats.activity.dayTitle');
    expect(el.querySelector('[data-picked-open]')!.getAttribute('href')).toMatch(/^\/diary\?date=\d{4}-01-01$/);
    expect(navigate).not.toHaveBeenCalled();

    cell.click();
    expect(navigate).toHaveBeenCalledWith(['/diary'], { queryParams: { date: expect.stringMatching(/^\d{4}-01-01$/) } });
  });

  it("counts a past year's best streak inside the year and shows its record day instead of the current streak", () => {
    const { el } = setup(
      activity({
        year: 2025,
        days: [
          { date: '2025-03-02', hours: 4, gameCount: 1 },
          { date: '2025-03-03', hours: 6, gameCount: 2 },
        ],
        // All-time streaks from the API: neither belongs to 2025.
        currentStreak: { length: 9, startDate: '2026-12-01', endDate: '2026-12-09' },
        longestStreak: { length: 40, startDate: '2023-01-01', endDate: '2023-02-09' },
      }),
      2025,
    );
    expect(el.querySelector('[data-current-streak]')).toBeNull();
    expect(el.querySelector('[data-year-streak]')!.textContent).toContain('stats.days');
    const record = el.querySelector('[data-record-day]')!;
    expect(record.querySelector('a')!.getAttribute('href')).toBe('/diary?date=2025-03-03');
  });

  it('shows the current and best streaks in one card, next to the record day, in the current year', () => {
    const year = new Date().getFullYear();
    const { el } = setup(activity({ year, days: [{ date: `${year}-01-05`, hours: 2, gameCount: 1 }] }), year);
    const streaks = el.querySelector('[data-current-streak]')!;
    expect(streaks.textContent).toContain('stats.activity.currentStreak');
    expect(streaks.querySelector('[data-year-streak]')!.textContent).toContain('stats.activity.yearStreak');
    expect(el.querySelectorAll('[data-year-streak]')).toHaveLength(1);
    expect(el.querySelector('[data-record-day] a')!.getAttribute('href')).toBe(`/diary?date=${year}-01-05`);
    // Same order as a past year: the record day third, the streaks last.
    const cards = el.querySelectorAll('app-stat-card');
    expect(cards).toHaveLength(4);
    expect(cards[2].hasAttribute('data-record-day')).toBe(true);
    expect(cards[3].hasAttribute('data-current-streak')).toBe(true);
  });

  it("names the year's strongest weekday over the weekday chart", () => {
    const { el } = setup(activity());
    expect(el.querySelector('[data-weekday-caption]')!.textContent).toContain('stats.activity.topWeekday');
  });

  it('sets the heatmap apart as the hero and draws the hours tile trend of a past year', () => {
    const { el } = setup(activity({ year: 2025, days: [{ date: '2025-03-02', hours: 4, gameCount: 1 }] }), 2025);
    expect(el.querySelector('[data-activity-hero] [data-heat-cell]')).not.toBeNull();
    expect(el.querySelector('[data-visual="trend"]')).not.toBeNull();
    // A year has its month card beside the weekdays.
    expect(el.querySelector('[data-activity-spread]')!.className).toContain('lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]');
  });
});
