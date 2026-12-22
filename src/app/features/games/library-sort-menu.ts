import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { ICONS } from '../../shared/ui/icons';
import { LIBRARY_SORTS, LibrarySort, sortDirection } from './library.logic';

/** A sort and its direction, as the menu picks them. */
export interface LibrarySortChoice {
  sort: LibrarySort;
  reverse: boolean;
}

/**
 * Compact "Ordenar: Última partida ↓" button of the library toolbar, so the order shows without
 * opening the filter panel. Its menu lists the four sorts and the two directions of the current one.
 * It only reads and emits the library's sort: the page keeps it in the URL, shared with the panel.
 */
@Component({
  selector: 'app-library-sort-menu',
  imports: [TranslatePipe, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    <button
      type="button"
      (click)="open.set(!open())"
      class="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-label font-medium whitespace-nowrap text-text-2 hover:border-border-strong"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="('library.sortShort' | translate) + ': ' + (directionKey() | translate)"
      data-sort-trigger
    >
      <svg [lucideIcon]="icons.arrowUpDown" [size]="14" class="shrink-0 text-faint" aria-hidden="true"></svg>
      <span class="hidden text-muted sm:inline">{{ 'library.sortShort' | translate }}:</span>
      <span class="text-text">{{ 'library.sort.' + sort() | translate }}</span>
      <span class="font-mono text-brand-light" aria-hidden="true">{{ arrow() }}</span>
    </button>

    @if (open()) {
      <div
        role="menu"
        [attr.aria-label]="'library.sortLabel' | translate"
        class="absolute top-full right-0 z-40 mt-1.5 flex w-60 flex-col rounded-[10px] border border-border bg-surface p-1 shadow-[0_12px_32px_#0006]"
        data-sort-menu
      >
        @for (option of sorts; track option) {
          <button
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="option === sort()"
            (click)="pick({ sort: option, reverse: false })"
            class="flex min-h-10 items-center justify-between gap-4 rounded-md px-3 text-left text-label"
            [class]="option === sort() ? 'bg-brand-tint text-brand-lighter' : 'text-text-2 hover:bg-hover'"
            [attr.data-sort-menu-option]="option"
          >
            {{ 'library.sort.' + option | translate }}
            @if (option === sort()) {
              <svg [lucideIcon]="icons.check" [size]="14" aria-hidden="true"></svg>
            }
          </button>
        }
        <div class="my-1 border-t border-divider" role="separator"></div>
        @for (reversed of directions; track reversed) {
          <button
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="reversed === reverse()"
            (click)="pick({ sort: sort(), reverse: reversed })"
            class="flex min-h-10 items-center justify-between gap-4 rounded-md px-3 text-left text-label"
            [class]="reversed === reverse() ? 'bg-brand-tint text-brand-lighter' : 'text-text-2 hover:bg-hover'"
            [attr.data-sort-menu-direction]="reversed ? 'reversed' : 'normal'"
          >
            {{ 'library.sortDirection.' + sort() + '.' + (reversed ? 'reversed' : 'normal') | translate }}
            @if (reversed === reverse()) {
              <svg [lucideIcon]="icons.check" [size]="14" aria-hidden="true"></svg>
            }
          </button>
        }
      </div>
    }
  `,
})
export class LibrarySortMenu {
  protected readonly icons = ICONS;
  protected readonly sorts = LIBRARY_SORTS;
  protected readonly directions = [false, true] as const;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly sort = input<LibrarySort>('recent');
  readonly reverse = input(false);
  readonly sortChange = output<LibrarySortChoice>();

  protected readonly open = signal(false);
  protected readonly arrow = computed(() => (sortDirection(this.sort(), this.reverse()) === 'descending' ? '↓' : '↑'));
  protected readonly directionKey = computed(
    () => `library.sortDirection.${this.sort()}.${this.reverse() ? 'reversed' : 'normal'}`,
  );

  protected pick(choice: LibrarySortChoice): void {
    this.open.set(false);
    if (choice.sort !== this.sort() || choice.reverse !== this.reverse()) this.sortChange.emit(choice);
  }

  close(): void {
    this.open.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
