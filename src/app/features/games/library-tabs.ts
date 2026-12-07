import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/** The library's two pages: the games (`/games`) and the sagas they are grouped in (`/sagas`). */
@Component({
  selector: 'app-library-tabs',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0' },
  template: `
    <nav class="flex rounded-lg border border-border bg-bg p-[3px] md:inline-flex" [attr.aria-label]="'library.title' | translate" data-library-tabs>
      @for (tab of tabs; track tab.key) {
        <a
          [routerLink]="tab.link"
          class="flex flex-1 items-center justify-center rounded-md px-4 py-1.5 text-label font-medium pointer-coarse:min-h-10"
          [class]="tab.key === active() ? 'bg-brand-tint text-brand-lighter' : 'text-muted hover:text-text-2'"
          [attr.aria-current]="tab.key === active() ? 'page' : null"
          >{{ tab.label | translate }}</a
        >
      }
    </nav>
  `,
})
export class LibraryTabs {
  protected readonly tabs = [
    { key: 'games', link: '/games', label: 'library.tabs.games' },
    { key: 'sagas', link: '/sagas', label: 'library.tabs.sagas' },
  ] as const;
  readonly active = input.required<'games' | 'sagas'>();
}
