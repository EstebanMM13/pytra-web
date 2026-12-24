import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ModalSheet } from '../../../shared/ui/modal-sheet';
import { IgnoredItem, PlatformStore } from './platform-store';

/** The titles a platform no longer imports: link one to a library game, or restore it. */
@Component({
  selector: 'app-ignored-sheet',
  imports: [ModalSheet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal-sheet viewOnly [title]="'sync.ignored.title' | translate: { platform: store().nameKey | translate }" (closed)="closed.emit()">
      <p class="mb-3 text-label text-muted">{{ store().source + '.ignoredHint' | translate }}</p>
      <ul>
        @for (title of store().ignored(); track title.id) {
          <li class="flex items-center justify-between gap-3 border-t border-divider py-3" data-ignored-title>
            <span class="min-w-0 text-sm wrap-break-word text-text-2">
              {{ title.name }}
              @if (title.badge) {
                <span class="ml-1 font-mono text-caption text-muted">{{ title.badge }}</span>
              }
            </span>
            <div class="flex shrink-0 flex-wrap justify-end gap-2">
              <button
                type="button"
                (click)="linkTitle.emit(title)"
                [title]="'sync.link.actionHint' | translate"
                class="btn btn-secondary btn-sm min-h-11 md:min-h-0"
                data-link-ignored
              >
                {{ 'sync.link.action' | translate }}
              </button>
              <button type="button" (click)="store().unignore(title)" class="btn btn-secondary btn-sm min-h-11 md:min-h-0" data-unignore>
                {{ 'steam.unignore' | translate }}
              </button>
            </div>
          </li>
        } @empty {
          <li class="border-t border-divider py-6 text-center text-sm text-muted">{{ 'sync.ignored.empty' | translate }}</li>
        }
      </ul>
    </app-modal-sheet>
  `,
})
export class IgnoredSheet {
  readonly store = input.required<PlatformStore>();
  readonly linkTitle = output<IgnoredItem>();
  readonly closed = output<void>();
}
