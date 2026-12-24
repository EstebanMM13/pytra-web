import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SteamStore } from './steam-store';

/** Linking a Steam account: a button to Steam's own sign-in page. */
@Component({
  selector: 'app-steam-connect',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <p class="text-label leading-normal text-text-3">{{ 'steam.linkText' | translate }}</p>
    <button type="button" (click)="store().connect()" [disabled]="store().connecting()" class="btn btn-primary min-h-11 px-4 md:min-h-10 md:w-fit" data-connect>
      {{ 'steam.connect' | translate }}
    </button>
    <p class="text-xs leading-normal text-muted">{{ 'steam.publicNote' | translate }}</p>
  `,
})
export class SteamConnect {
  readonly store = input.required<SteamStore>();
}
