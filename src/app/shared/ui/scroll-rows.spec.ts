import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScrollRows } from './scroll-rows';

@Component({
  imports: [ScrollRows],
  template: `<div [appScrollRows]="3" data-list>
    @for (row of rows(); track row) {
      <p data-scroll-row [attr.data-n]="row"></p>
    }
  </div>`,
})
class Host {
  readonly rows = signal([1, 2, 3, 4, 5]);
}

describe('ScrollRows', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows its first rows whole and a bit of the next, scrolled or not, and as its content when they all fit', () => {
    // The list starts at 100; its rows are 50 tall.
    let scrolled = 0;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const n = Number((this as HTMLElement).dataset['n'] ?? 0);
      return { top: 100, bottom: 100 + n * 50 - scrolled } as DOMRect;
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const list = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-list]')!;
    expect(list.style.maxHeight).toBe('182px');

    scrolled = 40;
    Object.defineProperty(list, 'scrollTop', { value: 40 });
    fixture.componentInstance.rows.set([1, 2, 3, 4]);
    fixture.detectChanges();
    expect(list.style.maxHeight).toBe('182px');

    fixture.componentInstance.rows.set([1, 2, 3]);
    fixture.detectChanges();
    expect(list.style.maxHeight).toBe('none');
  });
});
