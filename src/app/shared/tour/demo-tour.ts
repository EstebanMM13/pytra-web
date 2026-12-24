import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, firstValueFrom, of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { StatsService } from '../../core/services/stats.service';
import { ExperienceService } from '../../core/services/experience.service';
import { GameService } from '../../core/services/game.service';
import { TopBarVisibility } from '../navbar/top-bar-visibility';
import { markCoverTransition } from '../utils/cover-transition';
import { canAnimate } from '../utils/motion';
import { ICONS } from '../ui/icons';
import { closeOverlay, isTopOverlay, openOverlay, trapTab } from '../ui/overlay-stack';
import { PytraMark } from '../ui/pytra-mark';
import { PytraWordmark } from '../ui/pytra-wordmark';
import { DemoTourService } from './demo-tour.service';
import {
  Box,
  SPOT_PAD,
  TOUR_STEPS,
  TourHop,
  TourLayout,
  TourStep,
  TourView,
  litLimit,
  scrimPath,
  tabRing,
  tourGame,
  tourLayout,
  tourOnlineGame,
  tourRun,
  tourTrail,
  tourYear,
} from './tour.logic';

/** How long a step waits for its target before showing its card without one. */
export const TARGET_TIMEOUT_MS = 5000;

/** Times of the way to the next page: the dimmed layer fading, the finger's trip and tap, a page's entrance. */
const VEIL_MS = 220;
const GLIDE_MS = 440;
const TAP_MS = 200;
const ENTRANCE_MS = 340;
/** Longest wait for something to tap, and for it to stop moving. */
const TAP_TIMEOUT_MS = 2500;
const STILL_TIMEOUT_MS = 2000;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Guided tour over the real app: it opens each page itself and lights the part a step talks about and the
 * tab of the section it is in, with the rest of the page dimmed and out of reach. The light and the card
 * follow the target every frame, so data arriving late or a rotated phone never leave them behind. Escape, the skip button and the browser's or
 * Android's back button end it.
 *
 * Moving forward shows the way as a person would go: the dimmed layer and the card step aside, a finger taps
 * the tab, the poster or the run, and the app's own page transitions play. With reduced motion pages just change. Navigations replace the history entry, so back never replays the tour.
 */
@Component({
  selector: 'app-demo-tour',
  imports: [LucideDynamicIcon, TranslatePipe, PytraMark, PytraWordmark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './demo-tour.css',
  template: `
    <div #root class="tour" [class.tour-away]="away()" data-tour>
      <!-- The dimmed page, with a hole for the light and another for the section's tab. Closed, a hole is a point. -->
      <div class="tour-scrim" [style.clip-path]="scrim()" aria-hidden="true"></div>
      <div
        class="tour-spot tour-tab"
        [class.tour-spot-closed]="!tab()"
        [style.left.px]="tabBox().left"
        [style.top.px]="tabBox().top"
        [style.width.px]="tabBox().width"
        [style.height.px]="tabBox().height"
        aria-hidden="true"
        data-tour-tab
      ></div>
      <div
        class="tour-spot"
        [class.tour-spot-closed]="!layout()?.spot"
        [style.left.px]="spot().left"
        [style.top.px]="spot().top"
        [style.width.px]="spot().width"
        [style.height.px]="spot().height"
        aria-hidden="true"
        data-tour-spot
      ></div>
      @if (pointer(); as at) {
        <div
          class="tour-pointer"
          [class.tour-pointer-pressed]="at.state === 'pressed'"
          [class.tour-pointer-hidden]="at.state === 'hidden'"
          [style.translate]="at.x + 'px ' + at.y + 'px'"
          aria-hidden="true"
          data-tour-pointer
        ></div>
      }

      <div
        #card
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        class="tour-card overflow-hidden rounded-2xl border border-brand-line bg-surface"
        [class.tour-card-placed]="placed()"
        [style.visibility]="layout() ? 'visible' : 'hidden'"
        [style.transform]="cardTransform()"
        [attr.aria-busy]="moving()"
      >
        <div class="h-1 bg-divider" aria-hidden="true">
          <div class="tour-progress h-full" [style.width.%]="progress()"></div>
        </div>
        <!-- One item, tracked by step: the content enters again on each one. -->
        @for (current of [step()]; track current.key) {
          <div class="tour-content p-4 md:p-5" [attr.data-tour-step]="current.key">
            <div class="flex items-center justify-between gap-3">
              @if (current.section; as section) {
                <p class="flex min-w-0 items-center gap-2.5" data-tour-section>
                  <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-[0_6px_18px_-4px_var(--pt-brand)]" aria-hidden="true">
                    <svg [lucideIcon]="section.icon" [size]="20"></svg>
                  </span>
                  <span class="flex min-w-0 flex-col leading-tight">
                    <span class="text-lead font-semibold text-brand-lighter">{{ section.label | translate }}</span>
                    @if (current.page) {
                      <span class="text-xs text-text-3">{{ 'tour.steps.' + current.key + '.page' | translate }}</span>
                    }
                  </span>
                </p>
              } @else {
                <span class="flex items-center gap-2.5" aria-hidden="true">
                  <app-pytra-mark class="tour-mark size-12" />
                  <app-pytra-wordmark class="font-display text-[32px] font-bold tracking-[-0.035em]" />
                </span>
              }
              @if (last()) {
                <button type="button" (click)="finish()" class="grid size-10 place-items-center rounded-lg text-muted hover:bg-hover hover:text-text" [attr.aria-label]="'common.close' | translate">
                  <svg [lucideIcon]="icons.x" [size]="18" aria-hidden="true"></svg>
                </button>
              } @else {
                <button type="button" (click)="finish()" class="min-h-10 rounded-lg px-3 text-label font-medium text-text-3 hover:bg-hover hover:text-text" data-tour-skip>
                  {{ 'tour.skip' | translate }}
                </button>
              }
            </div>
            <div aria-live="polite">
              <h2 id="tour-title" class="mt-3 font-display text-title font-bold tracking-[-0.02em]">{{ 'tour.steps.' + current.key + '.title' | translate }}</h2>
              <p id="tour-text" class="mt-1.5 text-sm leading-relaxed text-text-2">{{ 'tour.steps.' + current.key + '.text' | translate }}</p>
            </div>
          </div>
        }
        <div class="flex items-center gap-2 px-4 pb-4 md:px-5 md:pb-5">
          @if (last()) {
            <button type="button" (click)="finish()" class="btn btn-secondary min-h-11 flex-1 px-3" data-tour-explore>{{ 'tour.explore' | translate }}</button>
            <button #primary type="button" (click)="createAccount()" class="btn btn-primary min-h-11 flex-1 px-3" data-tour-register>{{ 'demo.createAccount' | translate }}</button>
          } @else {
            <span class="mr-auto font-mono text-label text-muted" data-tour-count>
              <span aria-hidden="true">{{ shown() + 1 }}/{{ steps.length }}</span>
              <span class="sr-only">{{ 'tour.progress' | translate: { step: shown() + 1, total: steps.length } }}</span>
            </span>
            @if (shown() > 0) {
              <button type="button" (click)="previous()" class="btn btn-secondary min-h-11 px-4" data-tour-previous>{{ 'tour.previous' | translate }}</button>
            }
            <button #primary type="button" (click)="next()" class="btn btn-primary min-h-11 px-5" data-tour-next>
              {{ (shown() === 0 ? 'tour.start' : 'tour.next') | translate }}
              <!-- The next page is loading. -->
              <span class="grid place-items-center" [class.animate-spin]="moving()">
                <svg [lucideIcon]="moving() ? icons.refreshCw : icons.arrowRight" [size]="15" aria-hidden="true"></svg>
              </span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class DemoTour {
  protected readonly icons = ICONS;
  protected readonly steps = TOUR_STEPS;

  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView!;
  private readonly router = inject(Router);
  private readonly games = inject(GameService);
  private readonly stats = inject(StatsService);
  private readonly runs = inject(ExperienceService);
  private readonly auth = inject(AuthService);
  private readonly tour = inject(DemoTourService);
  private readonly topBar = inject(TopBarVisibility);

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private readonly primary = viewChild<ElementRef<HTMLButtonElement>>('primary');

  /** Step on the card; it changes once the page and the target of the next one are there. */
  protected readonly shown = signal(0);
  protected readonly moving = signal(false);
  /** Travelling to the page of the next step, with nothing over the app. */
  protected readonly away = signal(false);
  protected readonly pointer = signal<{ x: number; y: number; state: 'up' | 'pressed' | 'hidden' } | null>(null);
  protected readonly step = computed(() => TOUR_STEPS[this.shown()]);
  protected readonly last = computed(() => this.shown() === TOUR_STEPS.length - 1);
  protected readonly progress = computed(() => ((this.shown() + 1) / TOUR_STEPS.length) * 100);

  protected readonly layout = signal<TourLayout | null>(null, { equal: same });
  /** Tab of the section the step is in, where the navigation has one. */
  protected readonly tab = signal<Box | null>(null, { equal: same });
  private readonly screen = signal({ width: 0, height: 0 }, { equal: same });
  /** From the second frame on, so the card does not fly in from the corner. */
  protected readonly placed = signal(false);
  /** A closed hole: a point in the centre. */
  private readonly point = computed<Box>(() => ({ left: this.screen().width / 2, top: this.screen().height / 2, width: 0, height: 0 }));
  protected readonly spot = computed<Box>(() => this.layout()?.spot ?? this.point());
  protected readonly tabBox = computed<Box>(() => this.tab() ?? this.point());
  protected readonly scrim = computed(() => scrimPath(this.screen(), this.spot(), this.tabBox()));
  protected readonly cardTransform = computed(() => {
    const card = this.layout()?.card;
    return card ? `translate(${Math.round(card.left)}px, ${Math.round(card.top)}px)` : null;
  });

  private target: HTMLElement | null = null;
  /** Section whose tab is lit: the next one as soon as its page starts to open. */
  private section: TourStep['section'];
  /** The light stays closed while the page under it changes. */
  private closed = true;
  private frame = 0;
  private alive = true;

  constructor() {
    const previousFocus = this.document.activeElement as HTMLElement | null;
    openOverlay(this, this.document.body);
    this.topBar.pin(this);
    // Capture, ahead of the page's own shortcuts (Ctrl K, Escape).
    const onKeydown = (event: KeyboardEvent) => this.onKeydown(event);
    this.window.addEventListener('keydown', onKeydown, { capture: true });

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart && event.navigationTrigger === 'popstate') this.finish();
    });

    afterNextRender(() => {
      this.follow();
      this.focusPrimary();
      void this.goTo(0, 1);
    });

    inject(DestroyRef).onDestroy(() => {
      this.alive = false;
      this.window.cancelAnimationFrame(this.frame);
      this.window.removeEventListener('keydown', onKeydown, { capture: true });
      this.topBar.unpin(this);
      closeOverlay(this, this.document.body);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    });
  }

  protected next(): void {
    void this.goTo(this.shown() + 1, 1);
  }

  protected previous(): void {
    void this.goTo(this.shown() - 1, -1);
  }

  protected finish(): void {
    this.tour.stop();
  }

  protected createAccount(): void {
    this.tour.stop();
    this.auth.logout();
    void this.router.navigate(['/register']);
  }

  /** Opens the page of the step and waits for its target; a step without a page is passed over in `direction`. */
  private async goTo(index: number, direction: 1 | -1): Promise<void> {
    const step = TOUR_STEPS[index];
    if (!step || this.moving()) return;
    this.moving.set(true);
    const route = await this.routeOf(step);
    if (!this.alive) return;
    if (route === null) {
      this.moving.set(false);
      return this.goTo(index + direction, direction);
    }
    this.section = step.section;
    if (this.router.url !== route) {
      this.closed = true;
      await this.travel(route, direction);
      if (!this.alive) return;
    }
    const target = step.target ? await this.waitFor(step.target) : null;
    if (!this.alive) return;
    if (target && this.away() && !step.atTop && !step.fixed) await this.reveal(target);
    if (!this.alive) return;
    this.away.set(false);
    this.target = target;
    this.closed = false;
    this.shown.set(index);
    this.moving.set(false);
    // The first and last steps swap the buttons, which drops the focus.
    this.window.requestAnimationFrame(() => this.alive && this.focusPrimary());
  }

  /** Goes to `route` tap by tap; back, when that takes several, in one change. */
  private async travel(route: string, direction: 1 | -1): Promise<void> {
    if (!canAnimate()) return this.open(route);
    const trail = tourTrail(this.router.url, route);
    this.away.set(true);
    await this.wait(VEIL_MS);
    for (const hop of direction === 1 || trail.length === 1 ? trail : [{ url: route, by: null }]) {
      if (hop.by) await this.tapHop(hop as TourHop);
      if (!this.alive) return;
      this.pointer.update((at) => at && { ...at, state: 'hidden' });
      await this.open(hop.url);
      await this.wait(ENTRANCE_MS);
      if (!this.alive) return;
    }
    this.pointer.set(null);
  }

  private async open(url: string): Promise<void> {
    await this.router.navigateByUrl(url, { replaceUrl: true }).catch(() => false);
    if (this.alive) this.window.scrollTo(0, 0);
  }

  /** Taps what opens the page of `hop`; the tour navigates itself, so the history gets no entries. */
  private async tapHop({ url, by }: TourHop): Promise<void> {
    if (by === 'link') {
      const link = await this.tap(`main a[href="${url}"]`);
      if (link && this.router.url.split('?')[0] === '/games') markCoverTransition(url.split('/')[2], link);
    } else if (by === 'period') {
      const button = await this.tap('[data-period-button]');
      if (!button) return;
      button.click();
      await this.tap(`[data-period-option="${this.router.parseUrl(url).queryParams['year'] ?? 'all'}"]`);
      // The same button closes the picker.
      if (this.alive) button.click();
    } else if (!(await this.tap(`[data-web-tab="${url}"], [data-mobile-tab="${url}"]`, 0)) && url === '/sync') {
      // Phones have it in the account menu, which goes away with the page.
      (await this.tap('[data-account-button]', 0))?.click();
      await this.tap(`[role="menu"] a[href="${url}"]`);
    }
  }

  /** Moves the finger to the first match, brought into view, and presses it. Null: there is none, or the tour ended. */
  private async tap(selector: string, timeout = TAP_TIMEOUT_MS): Promise<HTMLElement | null> {
    const element = await this.waitFor(selector, timeout);
    if (!element || !this.alive) return null;
    const view = this.view();
    const box = element.getBoundingClientRect();
    const inPage = !element.closest('.pt-top-bar, [data-mobile-nav], [role="dialog"], [role="menu"]');
    if (inPage && (box.top < view.top || box.bottom > view.height - view.bottom)) {
      await this.scrollSmoothly(element, box.top - (view.top + view.height - view.bottom - box.height) / 2);
    } else await this.still(element);
    if (!this.alive) return null;
    if (!this.pointer()) {
      const from = this.primary()?.nativeElement.getBoundingClientRect();
      if (from) this.pointer.set({ x: from.left + from.width / 2, y: from.top + from.height / 2, state: 'up' });
      // Drawn there first, so it has somewhere to come from.
      await this.wait(40);
    }
    const centre = () => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    let at = centre();
    // On a slow device it may still be moving: go after it.
    for (let trips = 0, reached = false; !reached && trips < 4 && this.alive; trips++) {
      this.pointer.set({ ...at, state: 'up' });
      await this.wait(GLIDE_MS);
      const now = centre();
      reached = Math.hypot(now.x - at.x, now.y - at.y) < 4;
      at = now;
    }
    this.pointer.set({ ...at, state: 'pressed' });
    await this.wait(TAP_MS);
    this.pointer.set({ ...at, state: 'up' });
    return this.alive ? element : null;
  }

  /** Scrolls to where the light will show `target`, so the page does not jump under it. */
  private async reveal(target: HTMLElement): Promise<void> {
    const { offsetWidth, offsetHeight } = this.card().nativeElement;
    const by = this.scrollNeeded(target, { width: offsetWidth, height: offsetHeight }, this.view());
    if (by !== 0) await this.scrollSmoothly(target, by);
  }

  private async scrollSmoothly(element: HTMLElement, by: number): Promise<void> {
    this.window.scrollBy({ top: by, behavior: 'smooth' });
    await this.still(element);
  }

  /** Waits until `element` stops moving: a scroll, or a sheet still sliding in. */
  private async still(element: HTMLElement): Promise<void> {
    const deadline = Date.now() + STILL_TIMEOUT_MS;
    let last = NaN;
    // Twice in the same place: a scroll takes a moment to start.
    for (let same = 0; same < 2 && this.alive && Date.now() < deadline; ) {
      await this.wait(50);
      const { top } = element.getBoundingClientRect();
      same = top === last ? same + 1 : 0;
      last = top;
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.window.setTimeout(resolve, ms));
  }

  /** Null when there is nothing to show (no such game, or it could not be loaded). */
  private async routeOf({ route }: TourStep): Promise<string | null> {
    if (route.startsWith('/')) return route;
    if (route === 'year') {
      const year = tourYear(await firstValueFrom(this.stats.getByYear().pipe(catchError(() => of([]))), { defaultValue: [] }));
      return year === null ? null : `/stats?year=${year}`;
    }
    const games = await firstValueFrom(this.games.findAll().pipe(catchError(() => of([]))), { defaultValue: [] });
    const game = route === 'online' ? tourOnlineGame(games) : tourGame(games);
    if (!game) return null;
    if (route !== 'run') return `/games/${game.id}`;
    const runs = await firstValueFrom(this.runs.findAllByGame(game.id).pipe(catchError(() => of([]))), { defaultValue: [] });
    const run = tourRun(runs);
    return run ? `/games/${game.id}/experiences/${run.id}` : null;
  }

  private waitFor(selector: string, timeout = TARGET_TIMEOUT_MS): Promise<HTMLElement | null> {
    const deadline = Date.now() + timeout;
    return new Promise((resolve) => {
      const look = () => {
        const found = this.find(selector);
        if (found || !this.alive || Date.now() >= deadline) resolve(found);
        else this.window.requestAnimationFrame(look);
      };
      look();
    });
  }

  /** First match on screen: the web and phone bars both exist, one of them with display: none. */
  private find(selector: string): HTMLElement | null {
    return Array.from(this.document.querySelectorAll<HTMLElement>(selector)).find((el) => el.getClientRects().length > 0) ?? null;
  }

  private follow(): void {
    if (!this.alive) return;
    this.place();
    this.frame = this.window.requestAnimationFrame(() => {
      if (this.layout()) this.placed.set(true);
      this.follow();
    });
  }

  private place(): void {
    const element = this.card().nativeElement;
    const card = { width: element.offsetWidth, height: element.offsetHeight };
    const view = this.view();
    this.screen.set({ width: view.width, height: view.height });
    this.tab.set(this.away() ? null : this.tabOf(this.section?.path));
    // A page that draws its loaded state anew replaces the element.
    const selector = this.step().target;
    if (selector && this.target && !this.target.isConnected) this.target = this.find(selector);
    if (this.closed) {
      // Keep the card where it is while the next page loads.
      const current = this.layout();
      this.layout.set(current ? { ...current, spot: null } : tourLayout(null, card, view));
      return;
    }
    if (this.step().atTop) {
      if (this.window.scrollY > 0) this.window.scrollTo(0, 0);
    } else if (this.target && !this.step().fixed) this.scrollTo(this.target, card, view);
    this.layout.set(tourLayout(this.target?.getBoundingClientRect() ?? null, card, view));
  }

  /** Brings the target under the top bar unless all of it is already in view. */
  private scrollTo(target: HTMLElement, card: { width: number; height: number }, view: TourView): void {
    const by = this.scrollNeeded(target, card, view);
    if (by !== 0) this.window.scrollBy(0, by);
  }

  private scrollNeeded(target: HTMLElement, card: { width: number; height: number }, view: TourView): number {
    const rect = target.getBoundingClientRect();
    const { top, bottom } = rect;
    const limit = litLimit(rect, card, view);
    const wanted = view.top + SPOT_PAD * 2;
    if (top >= wanted - 1 && bottom + SPOT_PAD <= limit) return 0;
    return Math.abs(top - wanted) > 1 ? top - wanted : 0;
  }

  /** The visible tab of `path`; phones have none for Sync, which is in the account menu. */
  private tabOf(path: string | undefined): Box | null {
    if (!path) return null;
    const tab =
      this.find(`[data-web-tab="${path}"], [data-mobile-tab="${path}"]`) ?? (path === '/sync' ? this.find('[data-account-button]') : null);
    if (!tab) return null;
    const { left, top, width, height } = tab.getBoundingClientRect();
    return tabRing({ left, top, width, height }, this.screen());
  }

  private view(): TourView {
    const bars = Array.from(this.document.querySelectorAll('.pt-top-bar'), (bar) => bar.getBoundingClientRect().bottom);
    const height = this.window.innerHeight;
    const tabBar = this.find('[data-mobile-nav]')?.getBoundingClientRect().height;
    return {
      // The layer's own width: the page's may include the room kept for the scrollbar.
      width: this.root().nativeElement.clientWidth,
      height,
      top: Math.max(0, ...bars),
      bottom: tabBar || parseFloat(this.window.getComputedStyle(this.root().nativeElement).paddingBottom) || 0,
    };
  }

  private focusPrimary(): void {
    this.primary()?.nativeElement.focus({ preventScroll: true });
  }

  private onKeydown(event: KeyboardEvent): void {
    if (!isTopOverlay(this)) return;
    const card = this.card().nativeElement;
    switch (event.key) {
      case 'Escape':
        this.finish();
        break;
      case 'ArrowRight':
        if (!this.last()) this.next();
        break;
      case 'ArrowLeft':
        this.previous();
        break;
      case 'Tab':
        trapTab(event, card, Array.from(card.querySelectorAll<HTMLElement>('button')));
        return;
      default:
        // The global search would open under the tour.
        if (!((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
}
