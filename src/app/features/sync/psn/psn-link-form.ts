import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { PsnStore } from './psn-store';

/** Linking a PlayStation account: PSN has no OAuth, the user types their public online ID. */
@Component({
  selector: 'app-psn-link-form',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form class="flex flex-col gap-3" novalidate (submit)="$event.preventDefault(); store().link()">
      <p class="text-label leading-normal text-text-3">{{ 'psn.linkText' | translate }}</p>
      <label for="psn-online-id" class="sr-only">{{ 'psn.onlineIdLabel' | translate }}</label>
      <div class="flex gap-2">
        <input
          id="psn-online-id"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          maxlength="32"
          [value]="store().onlineId()"
          (input)="store().onOnlineIdInput($any($event.target).value)"
          [disabled]="!store().status()?.configured"
          [attr.aria-invalid]="store().onlineIdInvalid()"
          [attr.aria-describedby]="store().onlineIdInvalid() ? 'psn-online-id-error' : null"
          [placeholder]="'psn.onlineIdPlaceholder' | translate"
          class="h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-lead text-text disabled:opacity-50 md:h-10 md:text-body"
        />
        <button
          type="submit"
          [disabled]="store().linking() || !store().status()?.configured"
          class="btn btn-primary min-h-11 shrink-0 px-4 md:min-h-10"
        >
          {{ (store().linking() ? 'psn.linking' : 'psn.link') | translate }}
        </button>
      </div>
      @if (store().onlineIdInvalid()) {
        <p id="psn-online-id-error" class="text-xs text-danger">{{ 'psn.errors.invalidOnlineId' | translate }}</p>
      }
      @if (!store().linkPrivate()) {
        <p class="text-xs leading-normal text-muted">{{ 'psn.publicNote' | translate }}</p>
      }
    </form>
  `,
})
export class PsnLinkForm {
  readonly store = input.required<PsnStore>();
}
