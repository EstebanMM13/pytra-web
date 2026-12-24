import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { StatsService } from '../../core/services/stats.service';
import { ExperienceService } from '../../core/services/experience.service';
import { GameService } from '../../core/services/game.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { DemoTour } from './demo-tour';
import { DemoTourService } from './demo-tour.service';
import { TOUR_STEPS } from './tour.logic';

/** Every page has every target. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<div data-playing></div><div data-library-toolbar></div><div data-game-runs></div><div data-hub-hero></div>
    <div data-run-figures></div><app-online-playtime-card /><button data-period-button></button><div data-hub-best></div><a data-web-tab="/games"></a><main><a href="/games/7"></a></main>
    <div data-calendar-card></div><div data-sync-accounts></div><div data-add-menu><button></button></div>`,
})
class Page {}

@Component({ imports: [RouterOutlet, DemoTour], template: `<router-outlet />@if (tour.active()) {<app-demo-tour />}` })
class Host {
  readonly tour = TestBed.inject(DemoTourService);
}

describe('DemoTour', () => {
  let fixture: ComponentFixture<Host>;
  let router: Router;
  const isDemo = signal(true);
  const logout = vi.fn();

  const $ = (selector: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector);
  const key = () => $('[data-tour-step]')?.dataset['tourStep'];
  const press = (name: string, init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true, ...init }));
  const reach = (step: string) =>
    vi.waitFor(() => {
      fixture.detectChanges();
      expect(key()).toBe(step);
      expect($('[role=dialog]')!.getAttribute('aria-busy')).toBe('false');
    });

  async function setup(games = of([{ id: 7, experienceCount: 3 }, { id: 9, category: 'ONLINE', totalHours: 5 }]) as ReturnType<GameService['findAll']>) {
    // jsdom has no layout: every element counts as visible.
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    isDemo.set(true);
    logout.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Page }]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => games } },
        { provide: StatsService, useValue: { getByYear: () => of([{ year: 2025, experienceCount: 9 }]) } },
        { provide: ExperienceService, useValue: { findAllByGame: () => of([{ id: 70, status: 'COMPLETADO' }]) } },
        { provide: AuthService, useValue: { logout } },
        { provide: TokenStorageService, useValue: { isDemo } },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Host);
    await router.navigateByUrl('/dashboard');
    TestBed.inject(DemoTourService).start();
    fixture.detectChanges();
    await reach('welcome');
  }

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('walks through the pages of the app and ends on the way to an account', async () => {
    await setup();
    const urls = [router.url];
    for (const step of TOUR_STEPS.slice(1)) {
      $('[data-tour-next]')!.click();
      await reach(step.key);
      urls.push(router.url);
    }
    expect(urls).toEqual([
      ...['/dashboard', '/dashboard', '/games', '/games/7', '/games/7/experiences/70', '/games/9'],
      ...['/stats', '/stats', '/stats?year=2025', '/diary', '/sync', '/dashboard', '/dashboard'],
    ]);
    expect($('[data-tour-skip]')).toBeNull();

    $('[data-tour-register]')!.click();
    fixture.detectChanges();
    expect(logout).toHaveBeenCalled();
    expect($('[data-tour]')).toBeNull();
    await vi.waitFor(() => expect(router.url).toBe('/register'));
  });

  it('names the section of each step and lights its tab', async () => {
    await setup();
    const lit = () => !$('[data-tour-tab]')!.classList.contains('tour-spot-closed');
    expect($('[data-tour-section]')).toBeNull();
    press('ArrowRight');
    await reach('home');
    expect($('[data-tour-section]')!.textContent).toContain('nav.home');
    expect(lit()).toBe(false); // This page has no tab for it.
    press('ArrowRight');
    await reach('library');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(lit()).toBe(true);
    });
    press('ArrowRight');
    await reach('game');
    expect($('[data-tour-section]')!.textContent).toContain('tour.steps.game.page');
    expect(lit()).toBe(true);
  });

  it('taps its way to the next page with nothing over the app, unless motion is reduced', async () => {
    await setup();
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const seen: string[] = [];
    const watch = () => {
      fixture.detectChanges();
      if ($('.tour-pointer-pressed')) seen.push(`${router.url} ${$('[data-tour]')!.classList.contains('tour-away')}`);
    };
    const arrive = (step: string) =>
      vi.waitFor(
        () => {
          watch();
          expect(key()).toBe(step);
          expect($('[role=dialog]')!.getAttribute('aria-busy')).toBe('false');
        },
        { timeout: 6000, interval: 20 },
      );
    press('ArrowRight');
    await arrive('home');
    expect(seen).toEqual([]); // The same page: nothing to tap.
    press('ArrowRight');
    await arrive('library');
    press('ArrowRight');
    await arrive('game');
    // Pressed on the page it leaves: the tab on Home, the poster in the library.
    expect([...new Set(seen)]).toEqual(['/dashboard true', '/games true']);
    expect(router.url).toBe('/games/7');
    expect($('[data-tour-pointer]')).toBeNull();
    expect($('[data-tour]')!.classList.contains('tour-away')).toBe(false);
    vi.unstubAllGlobals();
  }, 15000);

  it('can be skipped at any step and gives the page back', async () => {
    await setup();
    expect(document.body.style.overflow).toBe('hidden');
    $('[data-tour-next]')!.click();
    await reach('home');
    $('[data-tour-skip]')!.click();
    fixture.detectChanges();
    expect($('[data-tour]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('is driven with the keyboard and keeps the global search closed', async () => {
    await setup();
    press('ArrowRight');
    await reach('home');
    press('ArrowLeft');
    await reach('welcome');
    const page = vi.fn();
    document.addEventListener('keydown', page);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    document.removeEventListener('keydown', page);
    expect(page).not.toHaveBeenCalled();
    press('Escape');
    fixture.detectChanges();
    expect($('[data-tour]')).toBeNull();
  });

  it('passes over the game pages, both ways, when there is no game to open', async () => {
    await setup(throwError(() => new Error('down')));
    press('ArrowRight');
    await reach('home');
    press('ArrowRight');
    await reach('library');
    press('ArrowRight');
    await reach('stats');
    press('ArrowLeft');
    await reach('library');
  });

  it('ends with the demo session', async () => {
    await setup();
    isDemo.set(false);
    fixture.detectChanges();
    expect($('[data-tour]')).toBeNull();
  });
});
