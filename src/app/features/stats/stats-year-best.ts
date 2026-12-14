import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { RatedGame, YearSummary } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { CoverTilt } from '../../shared/ui/cover-tilt';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { ToastService } from '../../shared/toast/toast.service';
import { toastApiError } from '../../shared/utils/api-error';
import { gotyCoverUrl, yearCoverMap } from './stats-year.logic';

/** Games listed under the surprises and the disappointments. */
const HIGHLIGHT_LIMIT = 3;

/**
 * The best of a year, on the summary tab with a year picked: its game of the year, its surprises
 * and its disappointments (from the year summary the page already loaded). When games tie on the
 * GOTY's average, the most hours wins and the user can pick another one of them (saved per year).
 */
@Component({
  selector: 'app-stats-year-best',
  imports: [CoverTilt, GameCover, HoursPipe, LucideDynamicIcon, RatingPipe, RatingTonePipe, RouterLink, TranslatePipe, TranslatePluralPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './stats-year-best.html',
  styleUrls: ['./stats-year.css', '../../shared/ui/cover-tilt.css'],
})
export class StatsYearBest {
  protected readonly icons = ICONS;
  protected readonly highlightLimit = HIGHLIGHT_LIMIT;
  private readonly stats = inject(StatsService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  readonly summary = input.required<YearSummary>();
  /** The summary on screen: the page's, or the one answered by a GOTY pick until the page loads another. */
  protected readonly view = linkedSignal(() => this.summary());

  protected readonly gotyCover = computed(() => gotyCoverUrl(this.view()));
  /** Covers by game id: the surprises and disappointments carry none. */
  private readonly covers = computed(() => yearCoverMap(this.view()));

  /** The GOTY and the games tied with it, the GOTY first; empty without a tie. */
  protected readonly tiedGames = computed<RatedGame[]>(() => {
    const { goty, gotyTies } = this.view();
    return goty && gotyTies?.length ? [goty, ...gotyTies] : [];
  });
  protected readonly tieNames = computed(() => (this.view().gotyTies ?? []).map((g) => g.gameName).join(', '));
  protected readonly choosing = signal(false);
  protected readonly saving = signal(false);

  /** Saves the pick (null: back to the automatic one) and shows the summary the API answers. */
  protected choose(gameId: number | null): void {
    const year = this.view().year;
    this.saving.set(true);
    this.stats.chooseGoty(year, gameId).subscribe({
      next: (summary) => {
        this.saving.set(false);
        this.choosing.set(false);
        // The page may have moved to another year meanwhile.
        if (summary.year === this.summary().year) this.view.set(summary);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        toastApiError(this.toast, this.translate, err, 'years.gotyChooseError');
      },
    });
  }

  protected coverOf(gameId: number): string | null {
    return this.covers().get(gameId) ?? null;
  }
}
