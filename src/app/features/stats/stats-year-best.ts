import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { YearSummary } from '../../core/models/stats.model';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { RatingTonePipe } from '../../shared/pipes/rating-tone.pipe';
import { RatingPipe } from '../../shared/pipes/rating.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { CoverTilt } from '../../shared/ui/cover-tilt';
import { GameCover } from '../../shared/ui/game-cover';
import { ICONS } from '../../shared/ui/icons';
import { gotyCoverUrl, yearCoverMap } from './stats-year.logic';

/** Games listed under the surprises and the disappointments. */
const HIGHLIGHT_LIMIT = 3;

/**
 * The best of a year, on the summary tab with a year picked: its game of the year, its surprises
 * and its disappointments (from the year summary the page already loaded).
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
  readonly summary = input.required<YearSummary>();

  protected readonly gotyCover = computed(() => gotyCoverUrl(this.summary()));
  /** Covers by game id: the surprises and disappointments carry none. */
  private readonly covers = computed(() => yearCoverMap(this.summary()));

  protected coverOf(gameId: number): string | null {
    return this.covers().get(gameId) ?? null;
  }
}
