import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PlatformRef } from '../../core/models/platform.model';
import { platformNameKey } from '../../core/services/platform.logic';
import { Combobox, ComboboxOption } from '../../shared/ui/combobox';
import { Dropdown, DropdownOption } from '../../shared/ui/dropdown';
import { ICONS } from '../../shared/ui/icons';
import { GAME_CATEGORIES, LIBRARY_SORTS, LibraryCategoryFilter, LibrarySort, RatingRange } from './library.logic';
import { PreferencesService, RatingPrecision } from '../../core/services/preferences.service';
import { RatingScale, formatScaledPoint, isValidScaledRating, toRatingScale } from '../../shared/utils/rating-scale';

/**
 * "Filtrar y ordenar" button of the library toolbar with its panel: sort, type (category), achievements
 * (platinum, 100%), platforms, genres, developers and publishers.
 * A bottom sheet on phones, a popover under the button from md. Changes apply right away; the
 * parent keeps them in the URL.
 */
@Component({
  selector: 'app-library-filters',
  imports: [TranslatePipe, LucideDynamicIcon, Combobox, Dropdown],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <button
      #trigger
      type="button"
      (click)="toggle()"
      class="relative flex h-11 items-center gap-2 rounded-full border px-3.5 text-label font-medium whitespace-nowrap sm:px-4 md:h-9 md:px-3.5"
      [class]="count() ? 'border-brand-line bg-brand-tint text-text' : 'border-border bg-surface text-text-2 hover:border-border-strong'"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="
        (count() ? 'library.filters.buttonActive' : 'library.filters.button') | translate: { count: count() }
      "
    >
      <svg [lucideIcon]="icons.slidersHorizontal" [size]="15" class="shrink-0"></svg>
      <!-- Icon only on phones so the search placeholder fits; the aria-label keeps the name. -->
      <span class="hidden sm:inline">{{ 'library.filters.button' | translate }}</span>
      @if (count()) {
        <span class="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 font-mono text-caption leading-5 text-white">
          {{ count() }}
        </span>
      }
      @if (customSort()) {
        <span
          class="absolute top-1.5 right-2 size-2 rounded-full bg-gold ring-2 ring-surface md:top-1 md:right-1.5"
          data-sort-dot
          [attr.title]="'library.filters.sortChanged' | translate"
        ></span>
      }
    </button>

    @if (open()) {
      <div class="fixed inset-0 z-40 bg-black/50 md:hidden" (click)="close()" aria-hidden="true"></div>
      <div
        #panel
        role="dialog"
        tabindex="-1"
        [attr.aria-modal]="mobile() || null"
        (keydown)="trapFocus($event)"
        [attr.aria-label]="'library.filters.title' | translate"
        class="fixed inset-x-0 bottom-0 z-50 flex outline-none max-h-[85dvh] animate-modal-in flex-col overflow-y-auto rounded-t-2xl border-t border-border bg-surface px-5 pt-4 pb-[max(env(safe-area-inset-bottom),20px)] md:absolute md:inset-x-auto md:top-full md:right-0 md:bottom-auto md:mt-2 md:max-h-[70vh] md:w-[380px] md:rounded-xl md:border md:p-4 md:shadow-[0_12px_32px_#0006]"
      >
        <div class="mb-3 flex items-center justify-between gap-3">
          <h2 class="text-body font-semibold">{{ 'library.filters.title' | translate }}</h2>
          <button
            type="button"
            (click)="close()"
            class="grid size-8 place-items-center rounded-lg text-faint hover:bg-hover hover:text-text"
            [attr.aria-label]="'common.close' | translate"
          >
            <svg [lucideIcon]="icons.x" [size]="16"></svg>
          </button>
        </div>

        <section class="flex flex-col gap-2 border-t border-divider py-3.5">
          <h3 id="library-filter-sort" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
            {{ 'library.sortLabel' | translate }}
          </h3>
          <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="library-filter-sort">
            @for (option of sortChoices; track option) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="sort() === option"
                [attr.aria-label]="
                  sort() === option
                    ? ('library.sort.' + option | translate) + ': ' + (directionKey() | translate)
                    : ('library.sort.' + option | translate)
                "
                (click)="sortChange.emit(option)"
                class="flex items-center gap-1 rounded-full border px-3 py-1.5 text-label"
                [class]="sort() === option ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
                [attr.data-sort-option]="option"
              >
                {{ 'library.sort.' + option | translate }}
                @if (sort() === option) {
                  <svg
                    [lucideIcon]="icons.chevronDown"
                    [size]="14"
                    class="shrink-0 transition-transform"
                    [class.rotate-180]="reverse()"
                    aria-hidden="true"
                  ></svg>
                }
              </button>
            }
          </div>
          <p class="text-xs text-faint" data-sort-direction>
            {{ directionKey() | translate }} · {{ 'library.filters.sortAgain' | translate }}
          </p>
        </section>

        <section class="flex flex-col gap-2 border-t border-divider py-3.5" data-filter-rating>
          <h3 id="library-filter-rating" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
            {{ 'library.filters.rating' | translate }}
          </h3>
          <div class="flex gap-2" role="group" aria-labelledby="library-filter-rating">
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="text-xs text-text-2">{{ 'library.filters.ratingMin' | translate }}</span>
              <app-dropdown
                stretch
                class="w-full"
                [options]="ratingOptions()"
                [value]="ratingMinValue()"
                (valueChange)="setRatingMin($event)"
                [ariaLabel]="'library.filters.ratingMin' | translate"
                [highlighted]="ratingMinValue() !== ''"
                data-rating-min
              />
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="text-xs text-text-2">{{ 'library.filters.ratingMax' | translate }}</span>
              <app-dropdown
                stretch
                class="w-full"
                align="end"
                [options]="ratingOptions()"
                [value]="ratingMaxValue()"
                (valueChange)="setRatingMax($event)"
                [ariaLabel]="'library.filters.ratingMax' | translate"
                [highlighted]="ratingMaxValue() !== ''"
                data-rating-max
              />
            </div>
          </div>
          <p class="text-xs text-faint">{{ 'library.filters.ratingHint' | translate }}</p>
        </section>

        <section class="flex flex-col gap-2 border-t border-divider py-3.5">
          <h3 id="library-filter-type" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
            {{ 'library.filters.type' | translate }}
          </h3>
          <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="library-filter-type">
            @for (c of categoryChoices; track c) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="category() === c"
                (click)="categoryChange.emit(c)"
                class="rounded-full border px-3 py-1.5 text-label"
                [class]="category() === c ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
              >
                {{ (c === 'ALL' ? 'library.categoryAllShort' : 'category.' + c) | translate }}
              </button>
            }
          </div>
        </section>

        <section class="flex flex-col gap-2 border-t border-divider py-3.5">
          <h3 id="library-filter-achievements" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
            {{ 'library.filters.achievements' | translate }}
          </h3>
          <div class="flex flex-wrap gap-1.5" role="group" aria-labelledby="library-filter-achievements">
            <button
              type="button"
              [attr.aria-pressed]="platinum()"
              (click)="platinumChange.emit(!platinum())"
              class="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-label"
              [class]="platinum() ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
              data-filter-platinum
            >
              <svg [lucideIcon]="icons.platinum" [size]="14" class="shrink-0 text-platinum" aria-hidden="true"></svg>
              {{ 'library.filters.platinum' | translate }}
            </button>
            <button
              type="button"
              [attr.aria-pressed]="fullCompletion()"
              (click)="fullCompletionChange.emit(!fullCompletion())"
              class="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-label"
              [class]="fullCompletion() ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
              data-filter-full-completion
            >
              <svg [lucideIcon]="icons.badgeCheck" [size]="14" class="shrink-0 text-completion" aria-hidden="true"></svg>
              {{ 'library.filters.fullCompletion' | translate }}
            </button>
          </div>
        </section>

        @if (years().length) {
          <section class="flex flex-col gap-2 border-t border-divider py-3.5">
            <h3 id="library-filter-year" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
              {{ 'library.filters.year' | translate }}
            </h3>
            <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="library-filter-year" data-filter-years>
              @for (y of yearChoices(); track y ?? 'any') {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="playedYear() === y"
                  (click)="playedYearChange.emit(y)"
                  class="rounded-full border px-3 py-1.5 text-label"
                  [class]="playedYear() === y ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
                  [class.font-mono]="y !== null"
                >
                  {{ y === null ? ('library.filters.anyYear' | translate) : y }}
                </button>
              }
            </div>
            <p class="text-xs text-faint">{{ 'library.filters.yearHint' | translate }}</p>
          </section>
        }

        @if (platforms().length) {
          <section class="flex flex-col gap-2 border-t border-divider py-3.5">
            <h3 id="library-filter-platforms" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
              {{ 'library.filters.platforms' | translate }}
            </h3>
            <div class="flex flex-wrap gap-1.5" role="group" aria-labelledby="library-filter-platforms">
              @for (p of platforms(); track p.id) {
                <button
                  type="button"
                  [attr.aria-pressed]="isPlatformPicked(p.id)"
                  (click)="togglePlatform(p.id)"
                  class="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-label"
                  [class]="isPlatformPicked(p.id) ? 'border-brand-line bg-brand-tint text-text' : 'border-border text-text-2 hover:border-border-strong'"
                >
                  <span
                    class="size-1.5 shrink-0 rounded-full bg-platform-neutral"
                    [style.background-color]="p.color"
                    aria-hidden="true"
                  ></span>
                  {{ platformLabel(p.name) | translate }}
                </button>
              }
            </div>
          </section>
        }

        @if (genreOptions().length) {
          <section class="flex flex-col gap-2 border-t border-divider py-3.5">
            <h3 id="library-filter-genres" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
              {{ 'library.filters.genres' | translate }}
            </h3>
            <app-combobox
              multiple
              labelledBy="library-filter-genres"
              [options]="genreOptions()"
              [selected]="genreIds()"
              (selectedChange)="genresChange.emit($event)"
              placeholder="library.filters.genresPlaceholder"
            />
            <p class="text-xs text-faint">{{ 'library.filters.allHint' | translate }}</p>
          </section>
        }

        @if (developerOptions().length) {
          <section class="flex flex-col gap-2 border-t border-divider py-3.5">
            <h3 id="library-filter-developers" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
              {{ 'library.filters.developers' | translate }}
            </h3>
            <app-combobox
              multiple
              labelledBy="library-filter-developers"
              [options]="developerOptions()"
              [selected]="developerIds()"
              (selectedChange)="developersChange.emit(namesOf(developers(), $event))"
              placeholder="library.filters.developersPlaceholder"
            />
            <p class="text-xs text-faint">{{ 'library.filters.anyHint' | translate }}</p>
          </section>
        }

        @if (publisherOptions().length) {
          <section class="flex flex-col gap-2 border-t border-divider py-3.5">
            <h3 id="library-filter-publishers" class="text-caption font-medium tracking-[0.08em] text-muted uppercase">
              {{ 'library.filters.publishers' | translate }}
            </h3>
            <app-combobox
              multiple
              labelledBy="library-filter-publishers"
              [options]="publisherOptions()"
              [selected]="publisherIds()"
              (selectedChange)="publishersChange.emit(namesOf(publishers(), $event))"
              placeholder="library.filters.publishersPlaceholder"
            />
            <p class="text-xs text-faint">{{ 'library.filters.anyHint' | translate }}</p>
          </section>
        }

        <div class="flex items-center justify-between gap-3 border-t border-divider pt-3.5">
          <button
            type="button"
            (click)="cleared.emit()"
            [disabled]="!count()"
            class="text-label font-medium text-brand-light hover:underline disabled:opacity-40 disabled:hover:no-underline"
          >
            {{ 'library.filters.clear' | translate }}
          </button>
          <button
            type="button"
            (click)="close()"
            class="btn btn-primary btn-md"
          >
            {{ 'library.filters.done' | translate }}
          </button>
        </div>
      </div>
    }
  `,
})
export class LibraryFilters {
  protected readonly icons = ICONS;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly collapse = inject(CollapseStateService);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  /** Body overflow before the sheet locked it; null while unlocked. */
  private previousOverflow: string | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unlockScroll());
  }

  readonly category = input.required<LibraryCategoryFilter>();
  readonly sort = input<LibrarySort>('recent');
  /** The sort runs the other way (tapping the chosen sort again flips it). */
  readonly reverse = input(false);
  /** Picked game rating range; null: any rating. */
  readonly rating = input<RatingRange | null>(null);
  readonly platformIds = input.required<readonly string[]>();
  readonly genreIds = input.required<readonly number[]>();
  /** Platforms the library's games were played on. */
  readonly platforms = input.required<readonly PlatformRef[]>();
  /** Genres present in the library. */
  readonly genreOptions = input.required<readonly ComboboxOption[]>();
  /** Picked developer / publisher names (spelled as in `developers` / `publishers`). */
  readonly developerNames = input<readonly string[]>([]);
  readonly publisherNames = input<readonly string[]>([]);
  /** Developers / publishers present in the library, sorted. */
  readonly developers = input<readonly string[]>([]);
  readonly publishers = input<readonly string[]>([]);
  /** Only games with a platinum / a 100% run. */
  readonly platinum = input(false);
  readonly fullCompletion = input(false);
  /** Played-year options, most recent first; the section hides without them. */
  readonly years = input<readonly number[]>([]);
  /** Picked played year; null: any. */
  readonly playedYear = input<number | null>(null);
  /** Active filters set from stats links only (release decade, days, run hours), for the count. */
  readonly linkFilterCount = input(0);

  readonly categoryChange = output<LibraryCategoryFilter>();
  readonly platformsChange = output<string[]>();
  readonly genresChange = output<readonly number[]>();
  readonly developersChange = output<string[]>();
  readonly publishersChange = output<string[]>();
  readonly sortChange = output<LibrarySort>();
  readonly ratingChange = output<RatingRange | null>();
  readonly platinumChange = output<boolean>();
  readonly fullCompletionChange = output<boolean>();
  readonly playedYearChange = output<number | null>();
  /** Clears the filters (type, achievements, played year, platforms, genres, developers, publishers, stats links); the sort stays. */
  readonly cleared = output<void>();

  protected readonly categoryChoices: readonly LibraryCategoryFilter[] = ['ALL', ...GAME_CATEGORIES];
  protected readonly sortChoices = LIBRARY_SORTS;
  /** A sort other than the default: a dot on the button (the count is for filters only). */
  protected readonly customSort = computed(() => this.sort() !== 'recent' || this.reverse());
  /** Words for the chosen sort and direction ("Menos horas primero"). */
  protected readonly directionKey = computed(
    () => `library.sortDirection.${this.sort()}.${this.reverse() ? 'reversed' : 'normal'}`,
  );
  private readonly preferences = inject(PreferencesService);
  /**
   * "Cualquiera", then the steps of the rating scale and precision picked in the settings (values
   * stay 0–10, as stored and in the URL). A picked value off those steps (an older link) stays listed.
   */
  protected readonly ratingOptions = computed<DropdownOption[]>(() => {
    const scale = this.preferences.ratingScale();
    const steps = new Set(ratingFilterSteps(scale, this.preferences.ratingPrecision()));
    const range = this.rating();
    if (range && range.min > 0) steps.add(range.min);
    if (range?.max != null) steps.add(range.max);
    const lang = this.translate.getCurrentLang() ?? 'es';
    return [
      { value: '', label: 'library.filters.ratingAny' },
      ...[...steps]
        .sort((a, b) => a - b)
        .map((value) => ({ value: String(value), label: formatScaledPoint(value, scale, lang) })),
    ];
  });
  private readonly translate = inject(TranslateService);
  protected readonly ratingMinValue = computed(() => {
    const range = this.rating();
    return range && range.min > 0 ? String(range.min) : '';
  });
  protected readonly ratingMaxValue = computed(() => {
    const max = this.rating()?.max;
    return max !== null && max !== undefined ? String(max) : '';
  });
  protected readonly open = signal(false);
  protected readonly count = computed(
    () =>
      (this.category() !== 'ALL' ? 1 : 0) +
      (this.platinum() ? 1 : 0) +
      (this.fullCompletion() ? 1 : 0) +
      this.platformIds().length +
      this.genreIds().length +
      this.developerNames().length +
      this.publisherNames().length +
      (this.playedYear() !== null ? 1 : 0) +
      (this.rating() ? 1 : 0) +
      this.linkFilterCount(),
  );
  protected readonly yearChoices = computed<(number | null)[]>(() => [null, ...this.years()]);
  /** The combobox works with numeric ids: a name's id is its index in the (sorted) option list. */
  protected readonly developerOptions = computed(() => nameOptions(this.developers()));
  protected readonly publisherOptions = computed(() => nameOptions(this.publishers()));
  protected readonly developerIds = computed(() => idsOf(this.developers(), this.developerNames()));
  protected readonly publisherIds = computed(() => idsOf(this.publishers(), this.publisherNames()));
  protected readonly namesOf = namesOf;
  protected readonly platformLabel = (name: string): string => platformNameKey(name) ?? name;

  /** A new minimum; a maximum below it moves up with it. */
  protected setRatingMin(value: string): void {
    const min = value === '' ? 0 : Number(value);
    const max = this.rating()?.max ?? null;
    this.emitRating(min, max !== null && max < min ? min : max);
  }

  /** A new maximum; a minimum above it moves down with it. */
  protected setRatingMax(value: string): void {
    const max = value === '' ? null : Number(value);
    const min = this.rating()?.min ?? 0;
    this.emitRating(max !== null && min > max ? max : min, max);
  }

  private emitRating(min: number, max: number | null): void {
    this.ratingChange.emit(min <= 0 && max === null ? null : { min, max });
  }

  protected isPlatformPicked(id: number): boolean {
    return this.platformIds().includes(String(id));
  }

  protected togglePlatform(id: number): void {
    const key = String(id);
    const current = this.platformIds();
    this.platformsChange.emit(current.includes(key) ? current.filter((p) => p !== key) : [...current, key]);
  }

  /** Below md the panel is a modal bottom sheet: page scroll locked, focus trapped. */
  protected readonly mobile = computed(() => !this.collapse.atLeast('md')());

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.openPanel();
    }
  }

  private openPanel(): void {
    this.open.set(true);
    if (this.mobile()) this.lockScroll();
    afterNextRender(
      () => {
        const panel = this.panel()?.nativeElement;
        (this.focusables()[0] ?? panel)?.focus?.();
      },
      { injector: this.injector },
    );
  }

  /** Closes the panel; focus goes back to the trigger unless the user moved it elsewhere (outside click). */
  close(restoreFocus = true): void {
    if (!this.open()) return;
    this.open.set(false);
    this.unlockScroll();
    if (restoreFocus) this.trigger().nativeElement.focus?.();
  }

  protected onEscape(): void {
    this.close();
  }

  protected onDocumentClick(event: MouseEvent): void {
    // Outside clicks close the desktop popover; the mobile sheet has its own backdrop.
    const target = event.target as Node | null;
    if (this.open() && target && target.isConnected && !this.host.contains(target)) {
      const active = this.document.activeElement;
      // Only take focus back when it was in the panel or nowhere (not when the click focused a field).
      this.close(!active || active === this.document.body || this.host.contains(active));
    }
  }

  protected trapFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.mobile()) return;
    const items = this.focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || active === this.panel()?.nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusables(): HTMLElement[] {
    const panel = this.panel()?.nativeElement;
    return panel
      ? Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'))
      : [];
  }

  private lockScroll(): void {
    if (this.previousOverflow !== null) return;
    const body = this.document.body;
    this.previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
  }

  private unlockScroll(): void {
    if (this.previousOverflow === null) return;
    this.document.body.style.overflow = this.previousOverflow;
    this.previousOverflow = null;
  }
}

function nameOptions(names: readonly string[]): ComboboxOption[] {
  return names.map((label, id) => ({ id, label }));
}

/** Option ids (indexes in `names`) of the picked names; unknown names are skipped. */
export function idsOf(names: readonly string[], picked: readonly string[]): number[] {
  return picked.map((name) => names.indexOf(name)).filter((id) => id >= 0);
}

/** Names behind combobox option ids (indexes in `names`), in pick order. */
export function namesOf(names: readonly string[], ids: readonly number[]): string[] {
  return ids.flatMap((id) => (id >= 0 && id < names.length ? [names[id]] : []));
}

/**
 * Stored (0–10) half points the rating filter offers on a scale and precision: those that are a
 * whole step of the precision on that scale. 0–10: half points (whole without decimals); 0–100:
 * steps of 5; 0–5: whole, half or quarter points.
 */
export function ratingFilterSteps(scale: RatingScale, precision: RatingPrecision): number[] {
  return Array.from({ length: 21 }, (_, i) => i / 2).filter((stored) =>
    isValidScaledRating(toRatingScale(stored, scale), scale, precision),
  );
}
