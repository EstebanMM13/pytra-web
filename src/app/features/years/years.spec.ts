import { Component, input } from '@angular/core';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { YearExperience, YearSummary } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { StatsActivity } from '../stats/stats-activity';
import { StatsHabits } from '../stats/stats-habits';
import { StatsRatings } from '../stats/stats-ratings';
import { StatsYearPlatforms } from '../stats/stats-year-platforms';
import { Years } from './years';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

// The stats blocks load their own data (see their specs): here, only that the view shows them.
@Component({ selector: 'app-stats-activity', template: '{{ year() }}<ng-content />' })
class ActivityStub {
  readonly year = input<number>();
}
@Component({ selector: 'app-stats-habits', template: '{{ year() }}' })
class HabitsStub {
  readonly year = input<number>();
}
@Component({ selector: 'app-stats-ratings', template: '{{ year() }}' })
class RatingsStub {
  readonly year = input<number>();
}
@Component({ selector: 'app-stats-year-platforms', template: '{{ year() }}' })
class PlatformsStub {
  readonly year = input<number>();
}

function summary(partial: Partial<YearSummary>): YearSummary {
  return {
    year: 2025,
    totalHours: 50,
    experienceCount: 1,
    completedCount: 1,
    abandonedCount: 0,
    averageRating: 9,
    platinumCount: 0,
    fullCompletionCount: 0,
    hoursWithoutMonth: 0,
    months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: i === 2 ? 50 : 0 })),
    experiences: [],
    goty: null,
    topRated: [],
    mostPlayed: [],
    topSagas: [],
    topGenres: [],
    surprises: [],
    disappointments: [],
    note: { summary: null, highlights: null, updatedAt: null },
    ...partial,
  };
}

function run(gameId: number, gameName: string, coverImageUrl: string | null): YearExperience {
  return {
    experienceId: gameId * 10,
    gameId,
    gameName,
    coverImageUrl,
    runLabel: 'Run 1',
    status: 'COMPLETADO',
    hours: 20,
    rating: 9,
    platinum: false,
    fullCompletion: false,
  } as YearExperience;
}

describe('Years page', () => {
  function setup(data: YearSummary, view: string | null = null) {
    TestBed.configureTestingModule({
      imports: [Years],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ year: '2025' })),
            queryParamMap: of(convertToParamMap(view ? { view } : {})),
            snapshot: { paramMap: convertToParamMap({ year: '2025' }) },
          },
        },
        {
          provide: StatsService,
          useValue: {
            getYears: () => of([2025, 2024]),
            getByYear: () => of([]),
            getYearSummary: () => of(data),
          },
        },
      ],
    });
    TestBed.overrideComponent(Years, {
      remove: { imports: [Navbar, StatsActivity, StatsHabits, StatsRatings, StatsYearPlatforms] },
      add: { imports: [NavbarStub, ActivityStub, HabitsStub, RatingsStub, PlatformsStub] },
    });
    const fixture = TestBed.createComponent(Years);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it("blurs the GOTY's cover behind the year hero", () => {
    const el = setup(
      summary({
        goty: { gameId: 1, gameName: 'Goty', avgRating: 10, experienceCount: 1, totalHours: 40, coverImageUrl: 'goty.jpg' },
      }),
    );
    expect(el.querySelector('[data-year-hero] [data-year-backdrop]')!.getAttribute('src')).toBe('goty.jpg');
    // The GOTY card itself keeps the plain gold card: no blurred cover inside it.
    expect(el.querySelector('[data-goty-backdrop]')).toBeNull();
  });

  it('paints the abandoned stat icon in the abandoned status red', () => {
    const el = setup(summary({}));
    const card = [...el.querySelectorAll('app-stat-card')].find((c) => c.textContent!.includes('years.stats.abandoned'))!;
    expect((card.querySelector('svg') as SVGElement).style.color).toBe('var(--pt-danger)');
  });

  it('counts the tried runs of the year in their own sky blue card', () => {
    const el = setup(summary({ triedCount: 4 }));
    const card = [...el.querySelectorAll('app-stat-card')].find((c) => c.textContent!.includes('years.stats.tried'))!;
    expect(card.textContent).toContain('4');
    expect((card.querySelector('svg') as SVGElement).style.color).toBe('var(--pt-tried)');
  });

  it('falls back to the brand glow without a GOTY cover', () => {
    const el = setup(summary({}));
    expect(el.querySelector('[data-year-hero]')).not.toBeNull();
    expect(el.querySelector('[data-year-backdrop]')).toBeNull();
    expect(el.querySelector('[data-year-hero] app-pytra-mark')).not.toBeNull();
  });

  it('lists the runs as run rows with their cover behind them', () => {
    const el = setup(summary({ experiences: [run(1, 'Hades', 'hades.jpg')] }), 'detail');
    const rows = el.querySelectorAll('[data-year-run] app-run-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector('img[src="hades.jpg"]')).not.toBeNull();
  });

  it('shows the cover of each most played game, looked up from the runs', () => {
    const el = setup(
      summary({
        experiences: [run(1, 'Hades', 'hades.jpg')],
        mostPlayed: [{ gameId: 1, gameName: 'Hades', totalHours: 20 }],
        topRated: [{ gameId: 1, gameName: 'Hades', avgRating: 9, experienceCount: 1, totalHours: 20 }],
      }),
    );
    const mostPlayed = [...el.querySelectorAll('a .played-bar')].map((bar) => bar.closest('a')!);
    expect(mostPlayed).toHaveLength(1);
    expect(mostPlayed[0].querySelector('app-game-cover img')?.getAttribute('src')).toContain('hades.jpg');
    expect(el.querySelector('[data-rank-first]')!.textContent!.trim()).toBe('1');
  });

  it("gives the year's online play its own section, split from the runs in the hero", () => {
    const el = setup(
      summary({
        totalHours: 50,
        onlineHours: 20,
        onlineGames: [
          { gameId: 7, gameName: 'Arena', coverImageUrl: 'arena.jpg', hours: 15, dayCount: 9 },
          { gameId: 8, gameName: 'Raid', coverImageUrl: null, hours: 5, dayCount: 2 },
        ],
      }),
      'detail',
    );

    const section = el.querySelector('[data-year-online]')!;
    expect(section.textContent).toContain('years.online.title');
    const rows = section.querySelectorAll('[data-year-online-game]');
    expect([...rows].map((r) => r.textContent)).toEqual([expect.stringContaining('Arena'), expect.stringContaining('Raid')]);
    expect(rows[0].getAttribute('href')).toBe('/games/7');
    expect(rows[0].querySelector('img[src="arena.jpg"]')).not.toBeNull();
    expect(section.textContent).toMatch(/40\s?%/);
    expect(el.querySelector('[data-year-hero] [data-year-split]')).not.toBeNull();
  });

  it('keeps online play out of the best of the year: no online section, no online tag in most played', () => {
    const el = setup(
      summary({
        onlineHours: 20,
        onlineGames: [{ gameId: 7, gameName: 'Arena', coverImageUrl: null, hours: 20, dayCount: 9 }],
      }),
    );
    expect(el.querySelector('[data-year-online]')).toBeNull();
    // The online game still ranks by its hours, without a tag.
    expect(el.textContent).toContain('Arena');
    expect(el.querySelector('[data-online-tag]')).toBeNull();
  });

  it('leaves the online section and the hero split out of a year without online play', () => {
    const el = setup(summary({ onlineHours: 0, onlineGames: [] }));
    expect(el.querySelector('[data-year-online]')).toBeNull();
    expect(el.querySelector('[data-year-split]')).toBeNull();
  });

  it("links each most played genre to the library filtered by that genre and year, most hours first", () => {
    const el = setup(
      summary({ topGenres: [{ genreId: 3, genreName: 'RPG', gameCount: 2, experienceCount: 2, totalHours: 30 }] }),
      'detail',
    );
    const link = el.querySelector('[data-year-genre]')!;
    expect(link.getAttribute('href')).toBe('/games?genre=3&year=2025&sort=hours');
  });

  it('shows the empty-year card when the year has nothing', () => {
    const el = setup(summary({ experienceCount: 0, totalHours: 0, completedCount: 0 }));
    expect(el.querySelector('[data-empty-year]')).not.toBeNull();
  });

  it('keeps a year that only has hours (a postgame) out of the empty state', () => {
    const el = setup(summary({ experienceCount: 0, totalHours: 9.6, completedCount: 0 }));
    expect(el.querySelector('[data-empty-year]')).toBeNull();
  });

  it("tags each run with what it was in the year and shows that year's hours with the total", () => {
    const postgame = { ...run(1, 'Silksong', null), yearRole: 'POSTGAME', yearHours: 9.62, hours: 40, fullCompletion: true } as YearExperience;
    const credits = { ...run(2, 'Hades', null), yearRole: 'COMPLETED', yearHours: 20, hours: 20 } as YearExperience;
    const el = setup(summary({ experiences: [postgame, credits] }), 'detail');
    const [first, second] = [...el.querySelectorAll('[data-year-run]')];
    expect(first.querySelector('[data-year-role]')!.textContent).toContain('years.role.POSTGAME');
    expect(first.textContent).toContain('years.ofTotal');
    expect(second.querySelector('[data-year-role]')!.textContent).toContain('years.role.COMPLETED');
    expect(second.textContent).not.toContain('years.ofTotal');
  });

  it('lists the runs played in the year oldest first, and newest first on demand', () => {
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
      }), 'detail');
    const names = () => [...el.querySelectorAll('[data-year-run]')].map((r) => r.textContent!.match(/Saros|Silksong|Hades/)![0]);
    expect(names()).toEqual(['Silksong', 'Hades', 'Saros']);
    expect(el.textContent).not.toContain('years.byRating');

    const toggle = el.querySelector<HTMLButtonElement>('[data-run-order]')!;
    expect(toggle.textContent).toContain('years.order.oldest');
    toggle.click();
    TestBed.inject(ApplicationRef).tick();
    expect(names()).toEqual(['Saros', 'Hades', 'Silksong']);
    expect(toggle.textContent).toContain('years.order.newest');
  });

  it("lists the year's replays in their own card", () => {
    const replay = { ...run(1, 'Silksong', null), runLabel: 'Run 2', replay: true } as YearExperience;
    const el = setup(summary({ experiences: [replay, run(2, 'Hades', null)] }), 'detail');
    const rows = [...el.querySelectorAll('[data-year-replay]')];
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Silksong');
    expect(rows[0].textContent).toContain('Run 2');
  });

  it('keeps every breakdown figure on one line', () => {
    const el = setup(
      summary({
        topSagas: [{ sagaId: 1, sagaName: 'Spider-Man', gameCount: 1, experienceCount: 1, totalHours: 66.25 }],
        topGenres: [{ genreId: 1, genreName: 'Acción', gameCount: 3, experienceCount: 3, totalHours: 66.25 }],
      } as Partial<YearSummary>), 'detail');
    const figures = [...el.querySelectorAll('[data-breakdown-hours]')];
    expect(figures).toHaveLength(2);
    for (const figure of figures) expect(figure.classList).toContain('whitespace-nowrap');
  });

  it('shows the 100% of the year next to the platinums', () => {
    const el = setup(summary({ platinumCount: 2, fullCompletionCount: 3 }));
    const labels = [...el.querySelectorAll('app-stat-card')].map((c) => c.textContent!);
    const platinum = labels.findIndex((t) => t.includes('years.stats.platinums'));
    expect(labels[platinum + 1]).toContain('years.stats.fullCompletions');
    expect(labels[platinum + 1]).toContain('3');
  });

  it('sits in the summary tab of the stats area', () => {
    const el = setup(summary({}));
    expect(el.querySelector('[data-stats-tabs] [aria-current="page"]')!.getAttribute('data-stats-tab')).toBe('summary');
  });

  it('opens on the best of the year, with its note, leaving the activity and the detail to their views', () => {
    const el = setup(summary({ experiences: [run(1, 'Hades', null)] }), 'nope');
    expect(el.querySelector('app-stat-card')).not.toBeNull();
    expect(el.querySelector('#year-note-summary')).not.toBeNull();
    expect(el.querySelector('[data-year-run], app-stats-activity, app-stats-habits')).toBeNull();
  });

  it('shows the hours per month and the calendar in the activity view', () => {
    const el = setup(summary({}), 'activity');
    // The month chart goes inside the activity block, next to its weekday chart.
    const activity = el.querySelector('app-stats-activity')!;
    expect(activity.querySelector('app-mini-bar-chart')).not.toBeNull();
    expect(activity.textContent!.startsWith('2025')).toBe(true);
    expect(el.querySelector('#year-note-summary, [data-year-run], app-stats-habits')).toBeNull();
  });

  it('shows the calendar of a year without runs (it may have diary days)', () => {
    const el = setup(summary({ experienceCount: 0, totalHours: 0 }), 'activity');
    expect(el.querySelector('app-stats-activity')).not.toBeNull();
    expect(el.querySelector('[data-empty-year]')).toBeNull();
  });

  it("shows the runs and the year's platforms, habits and ratings in the detail view", () => {
    const el = setup(summary({ experiences: [run(1, 'Hades', null)] }), 'detail');
    expect(el.querySelectorAll('[data-year-run]')).toHaveLength(1);
    for (const block of ['app-stats-year-platforms', 'app-stats-habits', 'app-stats-ratings']) {
      expect(el.querySelector(block)!.textContent).toBe('2025');
    }
  });

  it('says an empty year is empty in the detail view too, even with a note', () => {
    const note = { summary: 'x', highlights: null, updatedAt: null };
    const el = setup(summary({ experienceCount: 0, totalHours: 0, note }), 'detail');
    expect(el.querySelectorAll('[data-empty-year]')).toHaveLength(1);
    expect(el.querySelector('app-stats-habits')).toBeNull();
  });

  it('keeps the picked view when changing years', () => {
    const el = setup(summary({}), 'detail');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('[data-year-older]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/years', 2024], { queryParamsHandling: 'preserve' });
  });

  it('puts the picked view in the URL', () => {
    const el = setup(summary({}));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelectorAll<HTMLButtonElement>('[data-year-view] button')[1].click();
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { view: 'activity' }, replaceUrl: true }));
  });
});
