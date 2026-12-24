import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { AndroidAppService } from '../../../core/services/android-app.service';
import { UsageStatsService } from '../../../core/services/usage-stats.service';
import { ICONS } from '../../../shared/ui/icons';
import { ModalSheet } from '../../../shared/ui/modal-sheet';
import { AndroidPanel } from '../android/android-panel';
import { AccessTokens } from './access-tokens';

/** The connections that bring no games to review: Android play time and the Obsidian plugin's tokens. */
@Component({
  selector: 'app-other-connections',
  imports: [AccessTokens, AndroidPanel, LucideDynamicIcon, ModalSheet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="flex flex-col gap-3" aria-labelledby="pt-connections-title">
      <h2 id="pt-connections-title" class="text-xs font-semibold tracking-[0.08em] text-text-2 uppercase md:text-label">
        {{ 'sync.connections.title' | translate }}
      </h2>
      <ul class="divide-y divide-divider rounded-[14px] border border-card-border card-glass">
        <li class="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-3.5 py-3.5 md:px-[18px]" data-connection="android">
          <span class="grid size-10 shrink-0 place-items-center rounded-[11px] bg-divider text-text" aria-hidden="true">
            <svg [lucideIcon]="icons.install" [size]="20"></svg>
          </span>
          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-semibold md:text-[15px]">{{ 'androidUsage.title' | translate }}</h3>
            <p class="text-label text-text-3">
              {{ (usageAvailable() ? 'sync.connections.androidHintApp' : 'sync.connections.androidHint') | translate }}
            </p>
          </div>
          @if (usageAvailable()) {
            <button type="button" (click)="open.set('android')" class="btn btn-secondary min-h-11 px-3.5 max-sm:w-full md:min-h-10" data-open-android>
              {{ 'sync.connections.configure' | translate }}
            </button>
          } @else if (androidApp.available) {
            <a
              [href]="androidApp.url"
              (click)="androidApp.open($event)"
              class="btn btn-secondary min-h-11 px-3.5 max-sm:w-full md:min-h-10"
              data-download-android
            >
              {{ androidApp.labelKey | translate }}
            </a>
          }
        </li>
        <li class="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-3.5 py-3.5 md:px-[18px]" data-connection="obsidian">
          <span class="grid size-10 shrink-0 place-items-center rounded-[11px] bg-divider text-text" aria-hidden="true">
            <svg [lucideIcon]="icons.notebookPen" [size]="20"></svg>
          </span>
          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-semibold md:text-[15px]">Obsidian</h3>
            <p class="text-label text-text-3">{{ 'sync.connections.obsidianHint' | translate }}</p>
          </div>
          <button type="button" (click)="open.set('obsidian')" class="btn btn-secondary min-h-11 px-3.5 max-sm:w-full md:min-h-10" data-open-tokens>
            {{ 'sync.connections.manageTokens' | translate }}
          </button>
        </li>
      </ul>
    </section>

    @switch (open()) {
      @case ('android') {
        <app-modal-sheet viewOnly [title]="'androidUsage.title' | translate" (closed)="open.set(null)">
          <div class="flex flex-col gap-4"><app-android-panel /></div>
        </app-modal-sheet>
      }
      @case ('obsidian') {
        <app-modal-sheet viewOnly [title]="'profile.tokens.label' | translate" (closed)="open.set(null)">
          <app-access-tokens />
        </app-modal-sheet>
      }
    }
  `,
})
export class OtherConnections {
  protected readonly icons = ICONS;
  protected readonly androidApp = inject(AndroidAppService);

  /** This is the Android app and its APK can read the play time; elsewhere the row only explains it. */
  protected readonly usageAvailable = signal(false);
  protected readonly open = signal<'android' | 'obsidian' | null>(null);

  constructor() {
    void inject(UsageStatsService)
      .isAvailable()
      .then((available) => this.usageAvailable.set(available));
  }
}
