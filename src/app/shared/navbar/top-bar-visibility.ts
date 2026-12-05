import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

/** Scroll down this far (in one go) before the bar hides, so small jitters keep it. */
export const HIDE_AFTER_PX = 12;
/** Continuous scroll up that brings the bar back: a deliberate gesture, not any small nudge. */
export const SHOW_AFTER_UP_PX = 64;
/** Near the top of the page the bar always shows. */
export const TOP_ZONE_PX = 80;

/**
 * Whether the top bar (and what sticks under it, like the library toolbar) is hidden: it slides away
 * while scrolling down and comes back after a deliberate scroll up, on the top of the page, on every
 * new screen and while something pins it (an open menu). Mirrored on `<html data-top-bar-hidden>` for
 * the CSS (`pt-top-bar`, `pt-under-top-bar` in styles.css).
 */
@Injectable({ providedIn: 'root' })
export class TopBarVisibility {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly hiddenState = signal(false);
  readonly hidden = this.hiddenState.asReadonly();

  private readonly pins = new Set<object>();
  private lastY = 0;
  private downTravel = 0;
  private upTravel = 0;

  constructor() {
    const win = inject(DOCUMENT).defaultView;
    if (win) {
      this.lastY = win.scrollY;
      const onScroll = () => this.onScroll(win.scrollY);
      win.addEventListener('scroll', onScroll, { passive: true });
      inject(DestroyRef).onDestroy(() => win.removeEventListener('scroll', onScroll));
    }
    inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.show();
    });
  }

  /** Keeps the bar shown while `owner` (an open menu or panel) needs it. */
  pin(owner: object): void {
    this.pins.add(owner);
    this.show();
  }

  unpin(owner: object): void {
    this.pins.delete(owner);
  }

  show(): void {
    this.downTravel = 0;
    this.upTravel = 0;
    this.setHidden(false);
  }

  private onScroll(y: number): void {
    const delta = y - this.lastY;
    this.lastY = y;
    if (y <= TOP_ZONE_PX) {
      this.show();
    } else if (delta > 0) {
      this.upTravel = 0;
      this.downTravel += delta;
      if (this.downTravel >= HIDE_AFTER_PX && this.pins.size === 0) this.setHidden(true);
    } else if (delta < 0) {
      this.downTravel = 0;
      this.upTravel -= delta;
      if (this.upTravel >= SHOW_AFTER_UP_PX) this.setHidden(false);
    }
  }

  private setHidden(hidden: boolean): void {
    this.hiddenState.set(hidden);
    this.root.toggleAttribute('data-top-bar-hidden', hidden);
  }
}
