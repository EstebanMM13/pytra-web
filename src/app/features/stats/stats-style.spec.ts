import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { CompletionStats, RatingStats } from '../../core/models/stats.model';
import { RunFormLauncher } from '../../core/services/run-form-launcher.service';
import { StatsService } from '../../core/services/stats.service';
import { StatsStyleProfile } from './stats-style';

const ES = {
  stats: {
    style: {
      profile: {
        label: 'Tu perfil',
        finish: 'terminas {{value}} partidas',
        finishShare: '{{count}} de cada 10',
        duration: 'sueles tardar {{value}}',
        days: 'unos {{count}} días',
        days_one: 'un día',
        weeks: 'unas {{count}} semanas',
        weeks_one: 'una semana',
        weeksHalf: 'unas {{count}} semanas y media',
        weeksHalf_one: 'una semana y media',
        months: 'unos {{count}} meses',
        months_one: 'un mes',
        ratings: 'eres {{value}} con las notas',
        temperament: { generous: 'generoso', balanced: 'equilibrado', strict: 'exigente' },
      },
    },
  },
};

function completion(partial: Partial<CompletionStats> = {}, medianDays: number | null = 18): CompletionStats {
  return {
    year: null,
    completedCount: 7,
    abandonedCount: 2,
    triedCount: 1,
    replayCount: 0,
    timeToFinish: { sampleSize: 7, averageDays: 34, medianDays, fastest: null, slowest: null, buckets: [] },
    abandonmentByGenre: [],
    hoursBuckets: [],
    ...partial,
  };
}

function ratings(mean: number | null = 8.4): RatingStats {
  return {
    year: null,
    bucketSize: 0.5,
    ratedCount: mean === null ? 0 : 6,
    mean,
    median: mean,
    standardDeviation: mean === null ? null : 0.7,
    histogram: [],
    byGenre: [],
    byPlatform: [],
  };
}

describe('Stats style profile', () => {
  function setup(c: Observable<CompletionStats>, r: Observable<RatingStats>) {
    TestBed.configureTestingModule({
      imports: [StatsStyleProfile],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: RunFormLauncher, useValue: { saved$: new Subject() } },
        { provide: StatsService, useValue: { getCompletion: () => c, getRatings: () => r } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', ES);
    translate.use('es');
    const fixture = TestBed.createComponent(StatsStyleProfile);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const sentence = (el: HTMLElement) => el.querySelector('[data-profile-sentence]')?.textContent!.replace(/\s+/g, ' ').trim() ?? null;
  const strong = (el: HTMLElement) => [...el.querySelectorAll('[data-profile-sentence] strong')].map((s) => s.textContent!.trim());

  afterEach(() => TestBed.resetTestingModule());

  it('says how many runs are finished, how long they take and how ratings are given, values highlighted', () => {
    const el = setup(of(completion()), of(ratings()));
    expect(sentence(el)).toBe('Terminas 7 de cada 10 partidas, sueles tardar unas 2 semanas y media y eres generoso con las notas.');
    expect(strong(el)).toEqual(['7 de cada 10', 'unas 2 semanas y media', 'generoso']);
  });

  it('says the median in days, one week, weeks or months', () => {
    const say = (median: number) => {
      const el = setup(of(completion({}, median)), of(ratings(null)));
      const text = strong(el)[1];
      TestBed.resetTestingModule();
      return text;
    };
    expect(say(3)).toBe('unos 3 días');
    expect(say(1)).toBe('un día');
    expect(say(7)).toBe('una semana');
    expect(say(21)).toBe('unas 3 semanas');
    expect(say(90)).toBe('unos 3 meses');
  });

  it('leaves out the finish part before any closed run', () => {
    const el = setup(of(completion({ completedCount: 0, abandonedCount: 0, triedCount: 0 })), of(ratings(5)));
    expect(sentence(el)).toBe('Sueles tardar unas 2 semanas y media y eres exigente con las notas.');
  });

  it('leaves out the duration part without a median', () => {
    const el = setup(of(completion({}, null)), of(ratings(7)));
    expect(sentence(el)).toBe('Terminas 7 de cada 10 partidas y eres equilibrado con las notas.');
  });

  it('leaves out the ratings part without ratings, or when they fail to load', () => {
    expect(sentence(setup(of(completion()), of(ratings(null))))).toBe(
      'Terminas 7 de cada 10 partidas y sueles tardar unas 2 semanas y media.',
    );
    TestBed.resetTestingModule();
    expect(sentence(setup(of(completion()), throwError(() => new Error('down'))))).toBe(
      'Terminas 7 de cada 10 partidas y sueles tardar unas 2 semanas y media.',
    );
  });

  it('shows nothing without any data, and a placeholder while loading', () => {
    const empty = setup(of(completion({ completedCount: 0, abandonedCount: 0, triedCount: 0 }, null)), of(ratings(null)));
    expect(empty.querySelector('[data-profile]')).toBeNull();
    TestBed.resetTestingModule();
    const loading = setup(new Subject<CompletionStats>(), of(ratings()));
    expect(loading.querySelector('[data-profile-loading]')).not.toBeNull();
    expect(loading.querySelector('[data-profile-sentence]')).toBeNull();
  });
});
