import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { AchievementBadge } from '../../shared/achievements/achievement-badge';
import { Achievement, LEGEND_ID, groupByCategory } from '../../shared/achievements/achievements';
import { AchievementsStore } from '../../shared/achievements/achievements-store';
import { Navbar } from '../../shared/navbar/navbar';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { Skeleton } from '../../shared/ui/skeleton';
import { formatMediumDate } from '../../shared/utils/medium-date';

type AchievementFilter = 'all' | 'unlocked' | 'locked';

/** `/achievements`: every badge by category, with the overall progress, a filter and the unlock dates. */
@Component({
  selector: 'app-achievements-page',
  imports: [Navbar, TranslatePipe, AchievementBadge, Segmented, Skeleton],
  providers: [AchievementsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './achievements-page.html',
})
export class AchievementsPage {
  protected readonly store = inject(AchievementsStore);
  private readonly translate = inject(TranslateService);
  /** Below md the badges are compact, two per row. */
  protected readonly wide = inject(CollapseStateService).atLeast('md');
  /** The Pytriarca meta badge, the most important one: it spans its own row. */
  protected readonly legendId = LEGEND_ID;

  protected readonly filter = signal<AchievementFilter>('all');
  protected readonly filterOptions: SegmentedOption<AchievementFilter>[] = [
    { value: 'all', label: 'achievements.filter.all' },
    { value: 'unlocked', label: 'achievements.filter.unlocked' },
    { value: 'locked', label: 'achievements.filter.locked' },
  ];
  /** Filtered badges grouped by category with per-group unlocked counts. */
  protected readonly groups = computed(() => {
    const filter = this.filter();
    const list = (this.store.achievements() ?? []).filter((a) => filter === 'all' || a.unlocked === (filter === 'unlocked'));
    return groupByCategory(list).map((g) => ({ ...g, unlocked: g.items.filter((a) => a.unlocked).length }));
  });
  protected readonly emptyKey = computed(() =>
    this.filter() === 'unlocked' ? 'achievements.noneUnlocked' : 'achievements.emptyFilter',
  );

  /** "1 nov 2026" / "Nov 1, 2026" for a stored achievement; null when it has no unlock date. */
  protected unlockDate(badge: Achievement): string | null {
    return badge.unlocked ? formatMediumDate(badge.unlockedAt, this.translate.currentLang() === 'en' ? 'en' : 'es') : null;
  }
}
