import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatsService } from '../../core/services/stats.service';
import { SectionHeader } from '../../shared/ui/section-header';
import { StatsBar, StatsBarList } from '../stats/stats-bar-list';
import { statsFormat } from '../stats/stats-format';
import { waitingDays } from '../stats/stats-games.logic';
import { reloadingOnSave, statsLibrary } from '../stats/stats-library';
import { coverMap, shares } from '../stats/stats.logic';

/** Games listed before "show all": the library's own list is right below. */
const PREVIEW = 3;

/**
 * The games waiting longest in the backlog, above the library's Pendiente list: since when and for
 * how many days. An extra: it leaves no trace while loading, when it fails or with nothing pending.
 */
@Component({
  selector: 'app-library-longest-pending',
  imports: [TranslatePipe, SectionHeader, StatsBarList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block empty:hidden' },
  template: `
    @if (rows().length) {
      <section class="rounded-[14px] border border-card-border card-glass p-[18px] md:p-[22px]" data-longest-pending>
        <app-section-header collapseKey="library.longestPending" class="mb-3" [label]="'library.longestPending.title' | translate" />
        <app-stats-bar-list [bars]="rows()" [limit]="preview" ranked />
      </section>
    }
  `,
})
export class LibraryLongestPending {
  protected readonly preview = PREVIEW;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();
  private readonly library = statsLibrary();
  private readonly rankings = reloadingOnSave(() => this.stats.getGameRankings(), null);
  private readonly covers = computed(() => coverMap(this.library() ?? []));

  protected readonly rows = computed<StatsBar[]>(() => {
    const pending = this.rankings()?.longestPending ?? [];
    const now = new Date();
    const waits = pending.map((g) => waitingDays(g.pendingSince, now));
    const ratios = shares(waits);
    const month = new Intl.DateTimeFormat(this.format.locale(), { month: 'short', year: 'numeric' });
    return pending.map((g, i) => ({
      key: g.gameId,
      label: g.gameName,
      share: ratios[i],
      figure: this.format.text('library.longestPending.since', { date: month.format(new Date(g.pendingSince)) }),
      sub: this.format.plural('stats.days', waits[i]),
      link: ['/games', g.gameId],
      cover: { url: this.covers().get(g.gameId) ?? null, name: g.gameName },
    }));
  });
}
