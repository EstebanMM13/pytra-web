import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Game, GameRequest } from '../../../core/models/game.model';
import { GameService } from '../../../core/services/game.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { Combobox, ComboboxOption } from '../../../shared/ui/combobox';
import { ModalSheet } from '../../../shared/ui/modal-sheet';
import { toastApiError } from '../../../shared/utils/api-error';
import { dlcIndex, isDlc, isLibraryGame } from '../library.logic';

/** The update request that keeps everything of `game` but its base game, which becomes `parentGameId`. */
export function dlcLinkRequest(game: Game, parentGameId: number): GameRequest {
  return {
    name: game.name,
    developer: game.developer,
    publisher: game.publisher,
    releaseDate: game.releaseDate,
    category: game.category ?? 'SINGLEPLAYER',
    sagaId: game.sagaId,
    coverImageUrl: game.coverImageUrl,
    genreIds: game.genres.map((g) => g.id),
    backlog: game.backlog === true,
    parentGameId,
  };
}

/**
 * Adds a DLC from its base game's page: links a library game the user already has (e.g. a DLC added as a
 * game of its own), or asks the page to open the new game form with this base game already picked.
 */
@Component({
  selector: 'app-add-dlc-dialog',
  imports: [Combobox, ModalSheet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-sheet
      [title]="'game.dlc.add.title' | translate: { name: baseGame().name }"
      [saveLabel]="'game.dlc.add.link' | translate"
      [saving]="saving()"
      [saveDisabled]="selected().length === 0"
      (save)="link()"
      (closed)="closed.emit()"
    >
      <div class="flex flex-col gap-5">
        <div class="flex flex-col gap-1.5">
          <label [for]="inputId" class="text-sm text-muted">{{ 'game.dlc.add.existing' | translate }}</label>
          <app-combobox
            [inputId]="inputId"
            [options]="options()"
            [(selected)]="selected"
            [busy]="!loaded()"
            [limit]="50"
            placeholder="game.dlc.add.placeholder"
          />
          <p class="text-xs text-muted">{{ 'game.dlc.add.existingHint' | translate }}</p>
        </div>
        <div class="flex flex-col gap-1.5 border-t border-card-border pt-4">
          <p class="text-sm text-muted">{{ 'game.dlc.add.newHint' | translate }}</p>
          <button
            type="button"
            class="self-start rounded-lg border border-card-border px-3 py-2 text-sm font-medium text-text hover:bg-surface"
            (click)="createNew.emit()"
          >
            {{ 'game.dlc.add.createNew' | translate }}
          </button>
        </div>
      </div>
    </app-modal-sheet>
  `,
})
export class AddDlcDialog {
  private readonly gameService = inject(GameService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  readonly baseGame = input.required<Game>();

  /** Emits the game once it is a DLC of the base game. */
  readonly linked = output<Game>();
  /** The user wants a new game as DLC: the page opens the game form with the base game picked. */
  readonly createNew = output<void>();
  readonly closed = output<void>();

  protected readonly inputId = 'pt-add-dlc';
  protected readonly selected = signal<readonly number[]>([]);
  protected readonly saving = signal(false);
  private readonly games = toSignal(this.gameService.findAll());
  protected readonly loaded = computed(() => this.games() !== undefined);

  /** Library games that can become a DLC of the base game: not itself, not a DLC, without DLCs of their own. */
  protected readonly options = computed<ComboboxOption[]>(() => {
    const games = (this.games() ?? []).filter(isLibraryGame);
    const bases = dlcIndex(games);
    const baseId = this.baseGame().id;
    return games
      .filter((g) => g.id !== baseId && !isDlc(g) && !bases.has(g.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({ id: g.id, label: g.name }));
  });

  protected link(): void {
    const game = (this.games() ?? []).find((g) => g.id === this.selected()[0]);
    if (!game || this.saving()) return;
    this.saving.set(true);
    this.gameService.update(game.id, dlcLinkRequest(game, this.baseGame().id)).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.toast.success(this.translate.instant('game.dlc.add.done', { name: updated.name }));
        this.linked.emit(updated);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        toastApiError(this.toast, this.translate, err, 'game.saveError');
      },
    });
  }
}
