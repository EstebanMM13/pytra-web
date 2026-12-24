import { DestroyRef, Directive, ElementRef, afterEveryRender, inject, input } from '@angular/core';

/** Room under the last whole row: the fade of `card-scroll` (styles.css) falls there, on the start of the next row. */
const PEEK_PX = 32;

/**
 * Caps a scrolling list so its first `appScrollRows` rows (marked `data-scroll-row`) show whole, whatever
 * their size on this screen, with the next one peeking under them; with no more rows than that it is as
 * tall as its content. For lists whose size is a number of rows; the others use the `card-scroll` cap
 * (styles.css).
 */
@Directive({ selector: '[appScrollRows]' })
export class ScrollRows {
  readonly rows = input.required<number>({ alias: 'appScrollRows' });
  private readonly list: HTMLElement = inject(ElementRef).nativeElement;

  constructor() {
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => requestAnimationFrame(() => this.fit())) : null;
    let watched: Element | null = null;
    afterEveryRender(() => {
      this.fit();
      // The rows wrap with the width of the list, and grow when their covers or fonts arrive.
      const last = this.lastRow();
      if (last === watched) return;
      observer?.disconnect();
      observer?.observe(this.list);
      if (last) observer?.observe(last);
      watched = last;
    });
    inject(DestroyRef).onDestroy(() => observer?.disconnect());
  }

  /** The last row that shows without scrolling; null when they all fit. */
  private lastRow(): Element | null {
    const rows = this.list.querySelectorAll('[data-scroll-row]');
    return rows.length > this.rows() ? rows[this.rows() - 1] : null;
  }

  private fit(): void {
    const last = this.lastRow();
    if (!last) {
      this.list.style.maxHeight = 'none';
      return;
    }
    const height = last.getBoundingClientRect().bottom - this.list.getBoundingClientRect().top + this.list.scrollTop;
    this.list.style.maxHeight = `${Math.ceil(height) + PEEK_PX}px`;
  }
}
