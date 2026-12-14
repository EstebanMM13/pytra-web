import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { YearSummary } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsYearReview } from './stats-year-review';
import { yearRun as run, yearSummary as summary } from './stats-year.fixtures';

describe('Stats year review', () => {
  function setup(data: YearSummary, saveYearNote = vi.fn(() => of({ summary: 'Great', highlights: null, updatedAt: '2025-12-01T10:00:00' }))) {
    TestBed.configureTestingModule({
      imports: [StatsYearReview],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject(), openNewRun: vi.fn() } },
        { provide: StatsService, useValue: { getByYear: () => of([]), getYearSummary: () => of(data), saveYearNote } },
      ],
    });
    const fixture = TestBed.createComponent(StatsYearReview);
    fixture.componentRef.setInput('year', data.year);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return Object.assign(fixture.nativeElement as HTMLElement, { fixture, saveYearNote });
  }

  afterEach(() => TestBed.resetTestingModule());

  const card = (el: HTMLElement, label: string) => [...el.querySelectorAll('app-stat-card')].find((c) => c.textContent!.includes(label))!;

  it("blurs the GOTY's cover behind the year hero", () => {
    const el = setup(
      summary({ goty: { gameId: 1, gameName: 'Goty', avgRating: 10, experienceCount: 1, totalHours: 40, coverImageUrl: 'goty.jpg' } }),
    );
    expect(el.querySelector('[data-year-hero] [data-year-backdrop]')!.getAttribute('src')).toBe('goty.jpg');
    expect(el.querySelector('[data-year-hero] h2')!.textContent).toContain('2025');
  });

  it('falls back to the brand glow without a GOTY cover', () => {
    const el = setup(summary({}));
    expect(el.querySelector('[data-year-backdrop]')).toBeNull();
    expect(el.querySelector('[data-year-hero] app-pytra-mark')).not.toBeNull();
  });

  it('shows the eight figures, the tried runs and the 100% next to the platinums in their tones', () => {
    const el = setup(summary({ triedCount: 4, platinumCount: 2, fullCompletionCount: 3 }));
    expect(el.querySelectorAll('app-stat-card')).toHaveLength(8);
    expect((card(el, 'years.stats.abandoned').querySelector('svg') as SVGElement).style.color).toBe('var(--pt-danger)');
    expect(card(el, 'years.stats.tried').textContent).toContain('4');
    const labels = [...el.querySelectorAll('app-stat-card')].map((c) => c.textContent!);
    const platinum = labels.findIndex((t) => t.includes('years.stats.platinums'));
    expect(labels[platinum + 1]).toContain('years.stats.fullCompletions');
  });

  it('shows the cover of each most played game, looked up from the runs, and the top rated ranked', () => {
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

  it('splits the hours between runs and online in the hero, only with online play', () => {
    const online = setup(
      summary({ onlineHours: 20, onlineGames: [{ gameId: 7, gameName: 'Arena', coverImageUrl: null, hours: 20, dayCount: 9 }] }),
    );
    expect(online.querySelector('[data-year-hero] [data-year-split]')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup(summary({ onlineHours: 0, onlineGames: [] })).querySelector('[data-year-split]')).toBeNull();
  });

  it('shows the empty-year card when the year has nothing, but not for a year with only hours', () => {
    expect(setup(summary({ experienceCount: 0, totalHours: 0, completedCount: 0 })).querySelector('[data-empty-year]')).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup(summary({ experienceCount: 0, totalHours: 9.6, completedCount: 0 })).querySelector('[data-empty-year]')).toBeNull();
  });

  it("saves the year's note", () => {
    const el = setup(summary({}));
    const area = el.querySelector<HTMLTextAreaElement>('#year-note-summary')!;
    area.value = ' Great ';
    area.dispatchEvent(new Event('input'));
    el.fixture.detectChanges();
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('years.note.save'))!.click();
    expect(el.saveYearNote).toHaveBeenCalledWith(2025, { summary: 'Great', highlights: null });
  });
});
