import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { GameService } from '../../../core/services/game.service';
import { Combobox, ComboboxOption } from '../../../shared/ui/combobox';
import { ModalSheet } from '../../../shared/ui/modal-sheet';
import { isLibraryGame } from '../../games/library.logic';

/**
 * Picks the library game a synced title (Steam app or PSN title) belongs to, for titles the sync could not
 * match by name (PSN sends English names; the user may have renamed the game). The parent calls the API with
 * the emitted game id and passes back `saving` and `errorKey`.
 */
@Component({
  selector: 'app-link-game-dialog',
  imports: [Combobox, ModalSheet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-sheet
      [title]="'sync.link.title' | translate"
      [saveLabel]="'sync.link.save' | translate"
      [saving]="saving()"
      [saveDisabled]="selected().length === 0"
      (save)="submit()"
      (closed)="closed.emit()"
    >
      <div class="flex flex-col gap-4">
        <p class="text-sm text-text-2">{{ 'sync.link.intro' | translate: { name: titleName() } }}</p>
        <div class="flex flex-col gap-1.5">
          <label [for]="inputId" class="text-sm text-muted">{{ 'sync.link.gameLabel' | translate }}</label>
          <app-combobox
            [inputId]="inputId"
            [options]="options()"
            [(selected)]="selected"
            [busy]="options().length === 0 && !loaded()"
            [limit]="50"
            placeholder="sync.link.placeholder"
          />
        </div>
        <p class="text-xs text-muted">{{ 'sync.link.baselineHint' | translate }}</p>
        @if (errorKey(); as key) {
          <p role="alert" class="text-sm text-danger">{{ key | translate }}</p>
        }
      </div>
    </app-modal-sheet>
  `,
})
export class LinkGameDialog {
  private readonly gameService = inject(GameService);

  /** Name of the synced title, as the platform sends it. */
  readonly titleName = input.required<string>();
  readonly saving = input(false, { transform: booleanAttribute });
  readonly errorKey = input<string | null>(null);

  readonly link = output<number>();
  readonly closed = output<void>();

  protected readonly inputId = 'pt-link-game';
  protected readonly selected = signal<readonly number[]>([]);
  private readonly games = toSignal(this.gameService.findAll());
  protected readonly loaded = computed(() => this.games() !== undefined);
  /** Library games only: a pending game is not a place to link to. */
  protected readonly options = computed<ComboboxOption[]>(() =>
    (this.games() ?? [])
      .filter(isLibraryGame)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((game) => ({ id: game.id, label: game.name })),
  );

  protected submit(): void {
    const gameId = this.selected()[0];
    if (gameId !== undefined) this.link.emit(gameId);
  }
}
