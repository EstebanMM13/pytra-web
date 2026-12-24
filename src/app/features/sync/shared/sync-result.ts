import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePluralPipe } from '../../../shared/pipes/translate-plural.pipe';
import { SteamSyncResult } from '../../../core/models/steam.model';
import { SyncSource } from '../sync.logic';

/** Figures every integration reports after a sync. */
export type SyncResultCounts = Omit<SteamSyncResult, 'profilePrivate'>;

/**
 * One line in the account card: the linked games and, once a sync ran, what it brought. The API only
 * answers those figures to the sync itself, so before one there is nothing else to show. Skipped and
 * failed titles get their own line, since they need attention.
 */
@Component({
  selector: 'app-sync-result',
  imports: [TranslatePluralPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1 text-label text-text-3' },
  template: `
    <p class="flex flex-wrap gap-x-1.5 gap-y-0.5" data-sync-counts>
      <span>{{ 'sync.result.linked' | translatePlural: linkedGames() }}</span>
      @if (result(); as r) {
        <span [class.text-success]="r.newGamesPending > 0">· {{ 'sync.result.new' | translatePlural: r.newGamesPending }}</span>
        <span>· {{ 'sync.result.updated' | translatePlural: r.gamesUpdated }}</span>
      }
    </p>
    @if (result(); as r) {
      @if (r.skipped > 0) {
        <p class="text-gold">{{ source() + '.result.skipped' | translatePlural: r.skipped }}</p>
      }
      @if (r.errored > 0) {
        <p class="text-danger">{{ 'steam.result.errored' | translatePlural: r.errored }}</p>
      }
    }
  `,
})
export class SyncResult {
  readonly source = input.required<SyncSource>();
  readonly linkedGames = input.required<number>();
  readonly result = input<SyncResultCounts | null>(null);
}
