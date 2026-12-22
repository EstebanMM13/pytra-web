import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { LibraryCategoryFilter, LibrarySort, RatingRange } from './library.logic';
import { LibraryFilters, idsOf, namesOf, ratingFilterSteps } from './library-filters';

@Component({
  imports: [LibraryFilters],
  template: `<app-library-filters
    [category]="category()"
    [platformIds]="platforms()"
    [genreIds]="genres()"
    [sort]="sort()"
    (sortChange)="sort.set($event)"
    [reverse]="reverse()"
    [rating]="rating()"
    (ratingChange)="rating.set($event)"
    [platforms]="platformRefs"
    [genreOptions]="genreOptions"
    (categoryChange)="category.set($event)"
    (platformsChange)="platforms.set($event)"
    (genresChange)="genres.set($event)"
    [developerNames]="developerNames()"
    [publisherNames]="publisherNames()"
    [developers]="developers"
    [publishers]="publishers"
    (developersChange)="developerNames.set($event)"
    (publishersChange)="publisherNames.set($event)"
    [platinum]="platinum()"
    [fullCompletion]="fullCompletion()"
    (platinumChange)="platinum.set($event)"
    (fullCompletionChange)="fullCompletion.set($event)"
    (cleared)="cleared = cleared + 1"
  />`,
})
class Host {
  readonly category = signal<LibraryCategoryFilter>('ALL');
  readonly platforms = signal<readonly string[]>([]);
  readonly genres = signal<readonly number[]>([]);
  readonly sort = signal<LibrarySort>('recent');
  readonly reverse = signal(false);
  readonly rating = signal<RatingRange | null>(null);
  readonly platformRefs = [
    { id: 1, name: 'PC', color: '#888' },
    { id: 2, name: 'PS5', color: '#44f' },
  ];
  readonly genreOptions = [{ id: 7, label: 'RPG' }];
  readonly developerNames = signal<readonly string[]>([]);
  readonly publisherNames = signal<readonly string[]>([]);
  readonly developers = ['Capcom', 'FromSoftware', 'Nintendo EPD'];
  readonly publishers = ['Bandai Namco', 'Nintendo'];
  readonly platinum = signal(false);
  readonly fullCompletion = signal(false);
  cleared = 0;
}

describe('LibraryFilters', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector('button[aria-haspopup="dialog"]') as HTMLButtonElement;
    const button = (text: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent?.trim() === text)!;
    return { fixture, el, trigger, button };
  }

  it('opens the panel and applies type and platform picks right away', () => {
    const { fixture, el, trigger, button } = setup();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    button('category.ONLINE').click();
    button('PS5').click();
    fixture.detectChanges();
    button('PC').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.category()).toBe('ONLINE');
    expect(fixture.componentInstance.platforms()).toEqual(['2', '1']);
    // Count badge: type + 2 platforms.
    expect(trigger.textContent).toContain('3');

    button('PS5').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.platforms()).toEqual(['1']);
  });

  it('clears and closes on Escape', () => {
    const { fixture, el, trigger, button } = setup();
    fixture.componentInstance.genres.set([7]);
    trigger.click();
    fixture.detectChanges();
    button('library.filters.clear').click();
    expect(fixture.componentInstance.cleared).toBe(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('moves focus into the panel, locks page scroll on phones and gives focus back on close', async () => {
    const { fixture, el, trigger, button } = setup();
    document.body.appendChild(el);
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    // jsdom has no matchMedia: the component treats the viewport as a phone.
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog.contains(document.activeElement)).toBe(true);

    button('library.filters.done').click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
    el.remove();
  });

  it('keeps Tab inside the sheet on phones', async () => {
    const { fixture, el, trigger } = setup();
    document.body.appendChild(el);
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    const buttons = [...dialog.querySelectorAll('button')];
    buttons.at(-1)!.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true });
    buttons.at(-1)!.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(buttons[0]);
    fixture.destroy();
    expect(document.body.style.overflow).toBe('');
    el.remove();
  });

  it('sorts from the same panel; a custom sort shows a dot, not a filter count', () => {
    const { fixture, el, trigger, button } = setup();
    trigger.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-sort-dot]')).toBeNull();
    button('library.sort.rating').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.sort()).toBe('rating');
    expect(el.querySelector('[data-sort-dot]')).not.toBeNull();
    expect(trigger.querySelector('.font-mono')).toBeNull();
    expect(button('library.sort.rating').getAttribute('aria-checked')).toBe('true');
  });

  it('marks the chosen sort with its direction and says how to reverse it', () => {
    const { fixture, el, trigger, button } = setup();
    trigger.click();
    fixture.detectChanges();
    button('library.sort.hours').click();
    fixture.detectChanges();
    const arrow = () => button('library.sort.hours').querySelector('svg');
    const direction = () => el.querySelector('[data-sort-direction]')!.textContent!;
    expect(arrow()).not.toBeNull();
    expect(arrow()!.classList.contains('rotate-180')).toBe(false);
    expect(button('library.sort.name').querySelector('svg')).toBeNull();
    expect(direction()).toContain('library.sortDirection.hours.normal');
    expect(direction()).toContain('library.filters.sortAgain');

    fixture.componentInstance.reverse.set(true);
    fixture.detectChanges();
    expect(arrow()!.classList.contains('rotate-180')).toBe(true);
    expect(direction()).toContain('library.sortDirection.hours.reversed');
    expect(button('library.sort.hours').getAttribute('aria-label')).toContain('library.sortDirection.hours.reversed');
  });

  it('shows the custom sort dot for the default sort reversed', () => {
    const { fixture, el } = setup();
    fixture.componentInstance.reverse.set(true);
    fixture.detectChanges();
    expect(el.querySelector('[data-sort-dot]')).not.toBeNull();
  });

  it('filters by a rating range that counts as one filter and keeps min <= max', () => {
    const { fixture, el, trigger } = setup();
    trigger.click();
    fixture.detectChanges();
    // The app's themed dropdown (no native <select>): open it, then tap the option.
    const options = (selector: string) => {
      el.querySelector<HTMLButtonElement>(`${selector} button[aria-haspopup="listbox"]`)!.click();
      fixture.detectChanges();
      return [...el.querySelectorAll<HTMLElement>(`${selector} [role="option"]`)];
    };
    const pick = (selector: string, label: string) => {
      options(selector).find((o) => o.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    expect(el.querySelector('select')).toBeNull();
    pick('[data-rating-min]', '7');
    expect(fixture.componentInstance.rating()).toEqual({ min: 7, max: null });
    expect(trigger.textContent).toContain('1');

    pick('[data-rating-max]', '8,5');
    expect(fixture.componentInstance.rating()).toEqual({ min: 7, max: 8.5 });

    pick('[data-rating-max]', '5');
    expect(fixture.componentInstance.rating()).toEqual({ min: 5, max: 5 });

    pick('[data-rating-min]', '9');
    expect(fixture.componentInstance.rating()).toEqual({ min: 9, max: 9 });

    pick('[data-rating-max]', 'library.filters.ratingAny');
    pick('[data-rating-min]', 'library.filters.ratingAny');
    expect(fixture.componentInstance.rating()).toBeNull();
    expect(options('[data-rating-min]')).toHaveLength(22);
  });

  it('filters by developer and publisher with searchable multi-selects that count as filters', () => {
    const { fixture, el, trigger } = setup();
    fixture.componentInstance.publisherNames.set(['Nintendo']);
    trigger.click();
    fixture.detectChanges();
    expect(el.querySelector('#library-filter-developers')?.textContent).toContain('library.filters.developers');
    expect(el.querySelector('#library-filter-publishers')?.textContent).toContain('library.filters.publishers');

    const devInput = el.querySelector<HTMLInputElement>('input[aria-labelledby="library-filter-developers"]')!;
    devInput.focus();
    devInput.click();
    fixture.detectChanges();
    const option = [...el.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (o) => o.textContent?.trim() === 'FromSoftware',
    )!;
    option.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.developerNames()).toEqual(['FromSoftware']);
    expect(fixture.componentInstance.publisherNames()).toEqual(['Nintendo']);
    // Count badge: 1 developer + 1 publisher.
    expect(trigger.querySelector('.font-mono')?.textContent?.trim()).toBe('2');
  });
});

describe('LibraryFilters achievements', () => {
  it('toggles the platinum and 100% filters, each counting as one filter', () => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector('button[aria-haspopup="dialog"]') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    expect(el.querySelector('#library-filter-achievements')?.textContent).toContain('library.filters.achievements');
    const platinum = el.querySelector<HTMLButtonElement>('[data-filter-platinum]')!;
    const full = el.querySelector<HTMLButtonElement>('[data-filter-full-completion]')!;
    expect(platinum.textContent?.trim()).toBe('library.filters.platinum');
    expect(full.textContent?.trim()).toBe('library.filters.fullCompletion');
    expect(platinum.getAttribute('aria-pressed')).toBe('false');

    platinum.click();
    fixture.detectChanges();
    full.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.platinum()).toBe(true);
    expect(fixture.componentInstance.fullCompletion()).toBe(true);
    expect(platinum.getAttribute('aria-pressed')).toBe('true');
    expect(trigger.querySelector('.font-mono')?.textContent?.trim()).toBe('2');

    platinum.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.platinum()).toBe(false);
    expect(trigger.querySelector('.font-mono')?.textContent?.trim()).toBe('1');
  });
});

describe('library filter name ids', () => {
  const names = ['Capcom', 'FromSoftware', 'Sega'];

  it('maps picked names to option ids and back, skipping unknown ones', () => {
    expect(idsOf(names, ['Sega', 'Konami', 'Capcom'])).toEqual([2, 0]);
    expect(namesOf(names, [2, 0, 9, -1])).toEqual(['Sega', 'Capcom']);
    expect(namesOf(names, idsOf(names, ['FromSoftware']))).toEqual(['FromSoftware']);
  });
});

describe('ratingFilterSteps', () => {
  it('offers half points on 0-10 with decimals, whole points without them', () => {
    expect(ratingFilterSteps('10', 'hundredths')).toHaveLength(21);
    expect(ratingFilterSteps('10', 'half')).toHaveLength(21);
    expect(ratingFilterSteps('10', 'integer')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('offers steps of 5 on 0-100 (stored half points)', () => {
    const steps = ratingFilterSteps('100', 'integer');
    expect(steps).toHaveLength(21);
    expect(steps[1]).toBe(0.5);
  });

  it('follows the precision on 0-5: whole, half or quarter points', () => {
    expect(ratingFilterSteps('5', 'integer')).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ratingFilterSteps('5', 'half')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ratingFilterSteps('5', 'hundredths')).toHaveLength(21);
  });
});

describe('LibraryFilters rating scale', () => {
  // The preferences service saves its state again while the module is torn down: clear afterwards,
  // or the 'integer' precision leaks into the specs that run next in this worker.
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('pytra_preferences');
  });

  it('shows the rating range on the scale picked in the settings, keeping 0-10 values', () => {
    localStorage.setItem('pytra_preferences', JSON.stringify({ ratingScale: '100', ratingPrecision: 'integer' }));
    TestBed.configureTestingModule({ imports: [Host], providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[data-rating-min] button[aria-haspopup="listbox"]')!.click();
    fixture.detectChanges();
    const labels = [...el.querySelectorAll('[data-rating-min] [role="option"]')].map((o) => o.textContent!.trim());
    expect(labels.slice(0, 4)).toEqual(['library.filters.ratingAny', '0', '5', '10']);
    expect(labels.at(-1)).toBe('100');
    [...el.querySelectorAll<HTMLElement>('[data-rating-min] [role="option"]')].find((o) => o.textContent!.trim() === '85')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.rating()).toEqual({ min: 8.5, max: null });
  });
});
