import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { StatsBar, StatsBarList } from './stats-bar-list';

const rows = (prefix: string, count: number): StatsBar[] =>
  Array.from({ length: count }, (_, i) => ({ key: i, label: `${prefix} ${i}`, share: 1, figure: '1' }));

@Component({
  imports: [StatsBarList],
  template: `<app-stats-bar-list [bars]="bars()" reversible [ranked]="ranked()" [fill]="fill()" />`,
})
class Host {
  readonly bars = signal(rows('hours', 10));
  readonly ranked = signal(false);
  readonly fill = signal(false);
}

describe('StatsBarList', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const shown = () => el.querySelectorAll('[data-bar-row]').length;
    const list = () => el.querySelector('ul')!;
    return { fixture, shown, list };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('lists every row, scrolling inside the card', () => {
    const { list, shown } = setup();
    expect(shown()).toBe(10);
    expect(list().classList).toContain('card-scroll');
  });

  it('goes back to its top for another ranking or order, not on a refresh of the same rows', () => {
    const { fixture, list } = setup();
    list().scrollTop = 80;
    fixture.componentInstance.bars.set(rows('hours', 10));
    fixture.detectChanges();
    expect(list().scrollTop).toBe(80);
    fixture.componentInstance.bars.set(rows('rating', 10));
    fixture.detectChanges();
    expect(list().scrollTop).toBe(0);
    list().scrollTop = 80;
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-bar-order]')!.click();
    fixture.detectChanges();
    expect(list().scrollTop).toBe(0);
  });

  it('shares the height of its card between the rows of a short list', () => {
    const { fixture, list } = setup();
    const spread = (count: number) => {
      fixture.componentInstance.bars.set(rows('hours', count));
      fixture.detectChanges();
      return list().hasAttribute('data-spread');
    };
    expect(spread(6)).toBe(false);
    fixture.componentInstance.fill.set(true);
    expect(spread(6)).toBe(true);
    expect(spread(7)).toBe(false); // Long: it scrolls.
    expect(spread(2)).toBe(false); // Pulled too far apart.
  });

  it('numbers ranked rows, the first in a gold chip', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-rank-first]')).toBeNull();
    fixture.componentInstance.ranked.set(true);
    fixture.detectChanges();
    expect(el.querySelector('[data-rank-first]')!.textContent!.trim()).toBe('1');
    expect([...el.querySelectorAll('[data-rank]')].map((r) => r.textContent!.trim())).toEqual(['2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });

  it('reverses a long list with the order button, ranks kept', () => {
    const { fixture } = setup();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.ranked.set(true);
    fixture.detectChanges();
    const labels = () =>
      [...el.querySelectorAll('[data-bar-row]')].map(
        (r) => `${r.querySelector('[data-rank], [data-rank-first]')!.textContent!.trim()} ${r.querySelector('[title]')!.getAttribute('title')}`,
      );
    const order = el.querySelector<HTMLButtonElement>('[data-bar-order]')!;
    expect(order.getAttribute('aria-pressed')).toBe('false');

    order.click();
    fixture.detectChanges();
    expect(order.getAttribute('aria-pressed')).toBe('true');
    expect(labels()).toHaveLength(10);
    expect(labels()[0]).toBe('10 hours 9');
    expect(labels().at(-1)).toBe('1 hours 0');
    expect(el.querySelector('[data-rank-first]')!.textContent!.trim()).toBe('1');

    order.click();
    fixture.detectChanges();
    expect(labels()[0]).toBe('1 hours 0');
  });

  it('shows no order button on a short list', () => {
    const { fixture } = setup();
    fixture.componentInstance.bars.set(rows('hours', 6));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-bar-order]')).toBeNull();
  });
});
