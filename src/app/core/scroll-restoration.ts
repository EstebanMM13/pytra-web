import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';
import { Router, Scroll } from '@angular/router';
import { filter } from 'rxjs';

/** How long Back waits for the page to grow tall enough to restore its scroll position. */
export const RESTORE_TIMEOUT_MS = 4000;

/** User input that takes over the scroll: a restore still waiting gives up. */
const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/**
 * Scrolls `win` to `[x, y]` once the page is tall enough to get there: pages reload their data on
 * Back and are short until it arrives, so an immediate restore would stop near the top. Checks
 * every frame until the target fits or `timeoutMs` passes (then scrolls as far as it can), and
 * gives up as soon as the user scrolls. Returns a function that cancels the wait.
 */
export function restoreScrollWhenReady(win: Window, [x, y]: [number, number], timeoutMs = RESTORE_TIMEOUT_MS): () => void {
  const doc = win.document.documentElement;
  const deadline = Date.now() + timeoutMs;
  let frame = 0;
  let done = false;
  const stop = () => {
    done = true;
    win.cancelAnimationFrame(frame);
    for (const type of USER_SCROLL_EVENTS) win.removeEventListener(type, stop);
  };
  const tick = () => {
    if (done) return;
    const fits = doc.scrollHeight - win.innerHeight >= y;
    if (fits || Date.now() >= deadline) {
      win.scrollTo({ left: x, top: y, behavior: 'instant' });
      stop();
    } else {
      frame = win.requestAnimationFrame(tick);
    }
  };
  for (const type of USER_SCROLL_EVENTS) win.addEventListener(type, stop, { passive: true, once: true });
  tick();
  return stop;
}

/**
 * Router scrolling, used with `withInMemoryScrolling({ scrollPositionRestoration: 'disabled' })`:
 * a new page opens at the top (anchors stay with the router's `anchorScrolling`), and Back /
 * Forward return to the position the page was left at, waiting for its content (see
 * `restoreScrollWhenReady`). Call in an injection context (an app initializer).
 */
export function setUpScrollRestoration(): void {
  const win = inject(DOCUMENT).defaultView;
  if (!win) return;
  let cancel: (() => void) | null = null;
  const subscription = inject(Router)
    .events.pipe(filter((event): event is Scroll => event instanceof Scroll))
    .subscribe((event) => {
      cancel?.();
      cancel = null;
      if (event.position) {
        cancel = restoreScrollWhenReady(win, event.position);
      } else if (!event.anchor) {
        // Anchors are the router's own (`anchorScrolling: 'enabled'`).
        win.scrollTo({ left: 0, top: 0, behavior: 'instant' });
      }
    });
  inject(DestroyRef).onDestroy(() => {
    cancel?.();
    subscription.unsubscribe();
  });
}
