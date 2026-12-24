import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, of } from 'rxjs';
import { AchievementService } from '../../core/services/achievement.service';
import { GameService } from '../../core/services/game.service';
import { SagaService } from '../../core/services/saga.service';
import { StatsService } from '../../core/services/stats.service';
import { Achievement, applyStoredUnlocks, computeAchievements } from './achievements';

/**
 * The user's achievements for the pages that show them (the achievements page and its card in the
 * settings): computed from the library, merged with the stored unlocks, and the new ones recorded.
 * Provided by each page, so it loads when the page opens.
 */
@Injectable()
export class AchievementsStore {
  /** All badges in definition order (category, easier first); `null` while loading, `[]` when the data could not load. */
  readonly achievements = signal<Achievement[] | null>(null);
  readonly total = computed(() => this.achievements()?.length ?? 0);
  readonly unlockedCount = computed(() => (this.achievements() ?? []).filter((a) => a.unlocked).length);
  readonly unlockedPercent = computed(() => (this.total() ? Math.round((this.unlockedCount() / this.total()) * 100) : 0));

  constructor() {
    const service = inject(AchievementService);
    const stats = inject(StatsService);
    // combineLatest, not forkJoin: the cached lists render at once, a fresher emission recomputes.
    combineLatest({
      games: inject(GameService).findAll(),
      sagas: inject(SagaService).findAll(),
      summary: stats.getSummary(),
      years: stats.getByYear().pipe(catchError(() => of([]))),
      // Stored unlocks stay unlocked; without them the page still shows the computed ones.
      stored: service.getUnlocked().pipe(catchError(() => of([]))),
    })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        if (!data) {
          this.achievements.set([]);
          return;
        }
        const computed = computeAchievements(data);
        const merged = applyStoredUnlocks(computed, data.stored);
        this.achievements.set(merged);
        // Saves the new unlocks; the answer brings their unlock dates.
        service.recordNew(merged, data.stored).subscribe((stored) => this.achievements.set(applyStoredUnlocks(computed, stored)));
      });
  }
}
