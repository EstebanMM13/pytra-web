import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { RatingStats } from '../../core/models/stats.model';
import { PlatformService } from '../../core/services/platform.service';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsRatings } from './stats-ratings';

function ratings(partial: Partial<RatingStats> = {}): RatingStats {
  return {
    year: null,
    bucketSize: 0.5,
    ratedCount: 6,
    mean: 8.1,
    median: 8,
    standardDeviation: 0.7,
    histogram: Array.from({ length: 21 }, (_, i) => ({ from: i / 2, to: i === 20 ? 10 : (i + 1) / 2, count: i === 16 ? 4 : i === 17 ? 2 : 0 })),
    byGenre: [
      { genreId: 1, genreName: 'RPG', ratedCount: 4, averageRating: 8.5 },
      { genreId: 2, genreName: 'PUZZLE', ratedCount: 1, averageRating: 9.5 },
    ],
    byPlatform: [{ platformId: 1, name: 'PS5', color: '#6b93f5', ratedCount: 6, averageRating: 8.1 }],
    ...partial,
  };
}

describe('Stats ratings block', () => {
  function setup(data: RatingStats, year: number | null = 2025) {
    TestBed.configureTestingModule({
      imports: [StatsRatings],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getRatings: () => of(data) } },
        { provide: PlatformService, useValue: { platforms: () => null, load: () => of([]) } },
      ],
    });
    const fixture = TestBed.createComponent(StatsRatings);
    fixture.componentRef.setInput('year', year);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('draws the 21 half-point buckets in gold, labelling only the whole points', () => {
    const el = setup(ratings());
    const histogram = el.querySelector('[data-histogram]')!;
    expect(histogram.getAttribute('role')).toBe('img');
    expect(histogram.getAttribute('aria-label')).toContain('stats.ratings.histogramAria');
    const bars = histogram.querySelectorAll<HTMLElement>('[data-histogram-bar]');
    expect(bars).toHaveLength(21);
    expect(bars[16].style.height).toBe('100%');
    expect(bars[0].style.height).toBe('0%');
    const labels = [...el.querySelectorAll('[data-histogram-axis] > span')].map((s) => s.textContent!.trim());
    expect(labels).toHaveLength(21);
    expect(labels.filter(Boolean)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(labels[1]).toBe('');
  });

  it('sums the ratings up beside the histogram: mean with its read, median, deviation with its read and count', () => {
    const el = setup(ratings());
    const card = el.querySelector('[data-ratings-card]')!;
    expect(card.querySelector('[data-histogram]')).not.toBeNull();
    const mean = card.querySelector('[data-mean]')!;
    expect(mean.textContent).toContain('8,1');
    expect(mean.textContent).toContain('stats.ratings.temperament.generous');
    expect(mean.querySelector('app-stats-figure')!.innerHTML).toContain('text-gold');
    expect(card.querySelector('[data-median]')!.textContent).toContain('8');
    expect(card.querySelector('[data-deviation]')!.textContent).toContain('stats.ratings.spread.tight');
    expect(card.querySelector('[data-rated]')!.textContent).toContain('6');
  });

  it('links genres and platforms to the library', () => {
    const el = setup(ratings({ byGenre: [{ genreId: 1, genreName: 'RPG', ratedCount: 4, averageRating: 8.5 }] }));
    expect(el.querySelector('[data-genres] a')!.getAttribute('href')).toBe('/games?genre=1&year=2025&sort=rating');
    expect(el.querySelector('[data-platforms] a')!.getAttribute('href')).toBe('/games?platform=1&year=2025&sort=rating');
  });

  it('ranks genres and platforms by rating, with a link to the full rankings in the same period', () => {
    const el = setup(ratings());
    expect(el.querySelector('[data-genres] [data-rank-first]')).not.toBeNull();
    expect(el.querySelector('[data-platforms] [data-rank-first]')).not.toBeNull();
    expect(el.querySelector('[data-genres-all]')!.getAttribute('href')).toBe('/stats/genres?year=2025');
    expect(el.querySelector('[data-platforms-all]')!.getAttribute('href')).toBe('/stats/platforms?year=2025');
  });

  it('shows the lists per genre and platform for all time too', () => {
    const el = setup(ratings(), null);
    expect(el.querySelector('[data-genres]')).not.toBeNull();
    expect(el.querySelector('[data-platforms]')).not.toBeNull();
    expect(el.querySelector('[data-genres-all]')!.getAttribute('href')).toBe('/stats/genres');
  });

  it('keeps the short rankings to five rows', () => {
    const byPlatform = Array.from({ length: 8 }, (_, i) => ({ platformId: i + 1, name: `P${i}`, color: null, ratedCount: 2, averageRating: 9 - i / 2 }));
    const el = setup(ratings({ byPlatform }));
    expect(el.querySelectorAll('[data-platforms] [data-bar-row]')).toHaveLength(5);
  });

  it('hides genres with too few ratings', () => {
    const el = setup(ratings());
    expect(el.querySelectorAll('[data-genres] [data-bar-row]')).toHaveLength(1);
    expect(el.querySelector('[data-hidden-genres]')).not.toBeNull();
  });

  it('shows an empty state without ratings', () => {
    const el = setup(ratings({ ratedCount: 0, mean: null, median: null, standardDeviation: null, byGenre: [], byPlatform: [] }));
    expect(el.querySelector('[data-ratings-empty]')).not.toBeNull();
    expect(el.querySelector('[data-histogram]')).toBeNull();
  });
});
