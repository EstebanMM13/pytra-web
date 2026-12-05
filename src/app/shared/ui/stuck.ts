import { DOCUMENT, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/**
 * Sets `data-stuck` on a `position: sticky` element while it sits at its sticky `top` (the page
 * scrolled under it), so it can paint a backdrop only then (`data-stuck:` variants) instead of a
 * band across the page at rest.
 */
@Directive({ selector: '[appStuck]' })
export class Stuck {
  constructor() {
    const el: HTMLElement = inject(ElementRef).nativeElement;
    const win = inject(DOCUMENT).defaultView;
    if (!win) return;
    const check = () => {
      const top = parseFloat(win.getComputedStyle(el).top) || 0;
      el.toggleAttribute('data-stuck', win.scrollY > 0 && el.getBoundingClientRect().top <= top + 1);
    };
    win.addEventListener('scroll', check, { passive: true });
    win.addEventListener('resize', check, { passive: true });
    inject(DestroyRef).onDestroy(() => {
      win.removeEventListener('scroll', check);
      win.removeEventListener('resize', check);
    });
  }
}
