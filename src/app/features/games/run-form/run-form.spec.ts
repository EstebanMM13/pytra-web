import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { Experience, ExperienceStatus } from '../../../core/models/experience.model';
import { Game, GameCategory } from '../../../core/models/game.model';
import { Platform } from '../../../core/models/platform.model';
import { ExperienceService } from '../../../core/services/experience.service';
import { GameService } from '../../../core/services/game.service';
import { PlatformService } from '../../../core/services/platform.service';
import { PreferencesService } from '../../../core/services/preferences.service';
import { RunFormLauncher, RunFormRequest } from '../../../core/services/run-form-launcher.service';
import { UserDataCache } from '../../../core/services/user-data-cache';
import { ToastService } from '../../../shared/toast/toast.service';
import { todayIso } from '../../../shared/utils/run-dates';
import { RatingScale, ratingScaleMax } from '../../../shared/utils/rating-scale';
import { RunForm } from './run-form';

const PC: Platform = { id: 1, name: 'PC', color: '#8A857C', family: 'PC', legacyCode: 'PC', sortOrder: 10 };

function game(id: number, name: string, category: GameCategory): Game {
  return {
    id,
    name,
    developer: null,
    publisher: null,
    releaseDate: null,
    category,
    sagaId: null,
    sagaName: null,
    coverImageUrl: null,
    reviewStatus: 'CONFIRMED',
    genres: [],
    updatedAt: '2026-01-01T00:00:00',
  };
}

const GAMES = [game(1, 'Zelda', 'SINGLEPLAYER'), game(2, 'Fortnite', 'ONLINE'), game(3, 'COD', 'HYBRID')];

/** What the specs reach into: the form and the protected handlers the template calls. */
interface RunFormHarness {
  form: RunForm['form'];
  setStatus(status: ExperienceStatus): void;
  onEndDateChange(input: Pick<HTMLInputElement, 'value' | 'validity'>): void;
  games(): Game[] | null;
  selectGame(game: Game): void;
  onPostgameEndDateChange(input: Pick<HTMLInputElement, 'value' | 'validity'>): void;
  toggle(control: 'platinum' | 'fullCompletion' | 'replay' | 'postgame'): void;
  submit(): void;
}

function experience(overrides: Partial<Experience> = {}): Experience {
  return {
    id: 9,
    gameId: 2,
    runLabel: 'Season 1',
    year: null,
    status: 'EN_CURSO',
    rating: null,
    hours: 3,
    startDate: null,
    endDate: null,
    platform: 'PC',
    platformId: 1,
    platformName: 'PC',
    platformColor: '#8A857C',
    platinum: false,
    fullCompletion: false,
    replay: false,
    postgame: false,
    postgameEndDate: null,
    summary: null,
    pros: null,
    cons: null,
    notes: null,
    updatedAt: '2026-01-01T00:00:00',
    ...overrides,
  };
}

function dateInput(value: string, badInput = false): Pick<HTMLInputElement, 'value' | 'validity'> {
  return { value, validity: { badInput } as ValidityState };
}

describe('RunForm', () => {
  const launcher = { close: vi.fn(), notifySaved: vi.fn(), request: signal(null) };
  const toast = { success: vi.fn(), error: vi.fn(), show: vi.fn() };
  const cache = { invalidateAll: vi.fn() };
  let ratingScale: RatingScale = '10';

  afterEach(() => (ratingScale = '10'));

  /** `runCounts`: how many runs each game id already has (none by default). */
  function setup(request: RunFormRequest, runCounts: Record<number, number> = {}) {
    launcher.close.mockClear();
    toast.show.mockClear();
    TestBed.configureTestingModule({
      imports: [RunForm],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => of(GAMES), findById: (id: number) => of(GAMES.find((g) => g.id === id)) } },
        {
          provide: ExperienceService,
          useValue: {
            findAllByGame: (id: number) => of(Array.from({ length: runCounts[id] ?? 0 }, (_, i) => ({ id: i }))),
            update: (id: number) => of(experience({ id })),
          },
        },
        { provide: PlatformService, useValue: { platforms: signal([PC]), load: () => of([PC]) } },
        {
          provide: PreferencesService,
          useValue: {
            defaultPlatform: () => 'PC',
            ratingPrecision: () => 'hundredths',
            ratingScale: () => ratingScale,
            ratingMax: () => ratingScaleMax(ratingScale),
          },
        },
        { provide: RunFormLauncher, useValue: launcher },
        { provide: ToastService, useValue: toast },
        { provide: UserDataCache, useValue: cache },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(RunForm);
    fixture.componentRef.setInput('request', request);
    fixture.detectChanges();
    return { form: fixture.componentInstance as unknown as RunFormHarness, navigate, fixture };
  }

  it('saving invalidates the cached user data before notifying the launcher', () => {
    launcher.notifySaved.mockClear();
    cache.invalidateAll.mockClear();
    const { form } = setup({ mode: 'edit', experience: experience() });

    form.submit();

    expect(cache.invalidateAll).toHaveBeenCalledTimes(1);
    expect(launcher.notifySaved).toHaveBeenCalledWith({ experience: experience(), created: false });
    expect(cache.invalidateAll.mock.invocationCallOrder[0]).toBeLessThan(
      launcher.notifySaved.mock.invocationCallOrder[0],
    );
  });

  describe('hours as hours and minutes', () => {
    function hoursFields(): { hours: HTMLInputElement; minutes: HTMLInputElement } {
      return {
        hours: document.getElementById('run-form-hours') as HTMLInputElement,
        minutes: document.getElementById('run-form-hours-min') as HTMLInputElement,
      };
    }

    it('loads the stored decimal hours split into h and min', () => {
      setup({ mode: 'edit', experience: experience({ hours: 0.77 }) });
      expect(hoursFields().hours.value).toBe('0');
      expect(hoursFields().minutes.value).toBe('46');
    });

    it('saving still sends decimal hours', () => {
      const { form, fixture } = setup({ mode: 'edit', experience: experience({ hours: 3 }) });
      const update = vi.spyOn(TestBed.inject(ExperienceService), 'update');
      const { hours, minutes } = hoursFields();
      hours.value = '1';
      hours.dispatchEvent(new Event('input'));
      minutes.value = '30';
      minutes.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      form.submit();

      expect(update).toHaveBeenCalledWith(9, expect.objectContaining({ hours: 1.5 }));
    });

    it('rejects minutes over 59', () => {
      const { form, fixture } = setup({ mode: 'edit', experience: experience({ hours: 3 }) });
      const { minutes } = hoursFields();
      minutes.value = '75';
      minutes.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(form.form.controls.hours.hasError('hours')).toBe(true);
    });
  });

  describe('status and end date', () => {
    const create: RunFormRequest = { mode: 'create', gameId: 1, navigateOnCreate: false };

    it('completing fills today as end date, and clearing it reopens the run', () => {
      const { form } = setup(create);
      form.setStatus('COMPLETADO');
      expect(form.form.controls.endDate.value).toBe(todayIso());

      form.form.controls.endDate.setValue('');
      form.onEndDateChange(dateInput(''));
      expect(form.form.controls.status.value).toBe('EN_CURSO');
    });

    it('a past end date completes a run in progress, a future one does not', () => {
      const { form } = setup(create);
      form.setStatus('EN_CURSO');

      form.onEndDateChange(dateInput('2999-01-01'));
      expect(form.form.controls.status.value).toBe('EN_CURSO');

      form.onEndDateChange(dateInput('2020-05-01'));
      expect(form.form.controls.status.value).toBe('COMPLETADO');
    });

    it('a date being typed (empty value with badInput) does not reopen a completed run', () => {
      const { form } = setup(create);
      form.setStatus('COMPLETADO');

      form.onEndDateChange(dateInput('', true));
      expect(form.form.controls.status.value).toBe('COMPLETADO');
    });

    it('offers the four statuses in order (completed, in progress, tried, abandoned), each with its icon', () => {
      setup(create);
      const options = [...document.querySelectorAll<HTMLButtonElement>('app-segmented button[role="radio"]')];
      expect(options.map((o) => o.textContent!.trim())).toEqual([
        'status.COMPLETADO',
        'status.EN_CURSO',
        'status.PROBADO',
        'status.ABANDONADO',
      ]);
      expect(options.every((o) => o.querySelector('[data-option-icon] svg'))).toBe(true);
      expect(options[2].querySelector('[data-option-icon]')!.className).toContain('text-tried');
    });

    it('never changes a tried run', () => {
      const { form } = setup(create);
      form.setStatus('PROBADO');

      form.onEndDateChange(dateInput('2020-05-01'));
      form.onEndDateChange(dateInput(''));
      expect(form.form.controls.status.value).toBe('PROBADO');
    });

    it('never changes an abandoned run', () => {
      const { form } = setup(create);
      form.setStatus('ABANDONADO');

      form.onEndDateChange(dateInput('2020-05-01'));
      form.onEndDateChange(dateInput(''));
      expect(form.form.controls.status.value).toBe('ABANDONADO');
    });
  });

  describe('Replay default', () => {
    const create: RunFormRequest = { mode: 'create', gameId: 1, navigateOnCreate: false };

    it('is off for the first run of a game', () => {
      const { form } = setup(create);
      expect(form.form.controls.replay.value).toBe(false);
      expect(form.form.controls.runLabel.value).toBe('Run 1');
    });

    it('is on for a new run of a game that already has runs', () => {
      const { form } = setup(create, { 1: 2 });
      expect(form.form.controls.replay.value).toBe(true);
    });

    it('follows the game picked in the global form', () => {
      const { form } = setup({ mode: 'create', navigateOnCreate: true }, { 1: 1 });
      expect(form.form.controls.replay.value).toBe(false);
      form.selectGame(GAMES[0]);
      expect(form.form.controls.replay.value).toBe(true);
      form.selectGame(GAMES[2]);
      expect(form.form.controls.replay.value).toBe(false);
    });

    it('keeps the user choice once toggled', () => {
      const { form } = setup({ mode: 'create', navigateOnCreate: true }, { 1: 1, 3: 1 });
      form.selectGame(GAMES[0]);
      form.toggle('replay');
      expect(form.form.controls.replay.value).toBe(false);
      form.selectGame(GAMES[2]);
      expect(form.form.controls.replay.value).toBe(false);
    });

    it('keeps the stored value when editing a run', () => {
      const { form } = setup({ mode: 'edit', experience: experience({ gameId: 1, replay: false }) }, { 1: 3 });
      expect(form.form.controls.replay.value).toBe(false);
    });
  });

  describe('100% toggle', () => {
    it('flips on its own as a switch, leaving the platinum alone', () => {
      const { form, fixture } = setup({ mode: 'edit', experience: experience() });
      // ModalSheet moves itself to <body>.
      const button = document.querySelector<HTMLButtonElement>('button[aria-label="run.fullCompletionAria"]')!;
      expect(button.getAttribute('role')).toBe('switch');
      expect(button.getAttribute('aria-checked')).toBe('false');

      button.click();
      fixture.detectChanges();

      expect(form.form.controls.fullCompletion.value).toBe(true);
      expect(form.form.controls.platinum.value).toBe(false);
      expect(button.getAttribute('aria-checked')).toBe('true');
    });

    it('keeps the stored value when editing a run', () => {
      const { form } = setup({ mode: 'edit', experience: experience({ fullCompletion: true }) });
      expect(form.form.controls.fullCompletion.value).toBe(true);
      expect(form.form.controls.platinum.value).toBe(false);
    });
  });

  describe('postgame', () => {
    const postgameSwitch = () => document.querySelector<HTMLButtonElement>('button[data-postgame-switch]');
    const completed = (overrides: Partial<Experience> = {}) =>
      experience({ status: 'COMPLETADO', endDate: '2026-10-01', postgame: true, ...overrides });

    it('is only offered on a completed run', () => {
      const { form, fixture } = setup({ mode: 'edit', experience: experience() });
      expect(postgameSwitch()).toBeNull();

      form.setStatus('COMPLETADO');
      fixture.detectChanges();

      expect(postgameSwitch()?.getAttribute('aria-checked')).toBe('false');
      postgameSwitch()!.click();
      fixture.detectChanges();
      expect(form.form.controls.postgame.value).toBe(true);
      expect(postgameSwitch()!.getAttribute('aria-checked')).toBe('true');
    });

    it('its end date ends the postgame, and clearing the date resumes it', () => {
      const { form } = setup({ mode: 'edit', experience: completed() });
      expect(form.form.controls.postgame.value).toBe(true);

      form.onPostgameEndDateChange(dateInput('2026-10-20'));
      expect(form.form.controls.postgame.value).toBe(false);

      form.onPostgameEndDateChange(dateInput(''));
      expect(form.form.controls.postgame.value).toBe(true);
    });

    it('keeps the stored end date when editing a run', () => {
      const { form } = setup({ mode: 'edit', experience: completed({ postgame: false, postgameEndDate: '2026-10-20' }) });
      expect(form.form.controls.postgame.value).toBe(false);
      expect(form.form.controls.postgameEndDate.value).toBe('2026-10-20');
    });

    it('suggests ending it when the platinum or the 100% is marked, without changing it', () => {
      const { form, fixture } = setup({ mode: 'edit', experience: completed() });
      expect(document.querySelector('[data-postgame-hint]')).toBeNull();

      form.toggle('platinum');
      fixture.detectChanges();

      expect(document.querySelector('[data-postgame-hint]')?.textContent).toContain('runForm.postgameHint');
      expect(form.form.controls.postgame.value).toBe(true);
    });
  });

  describe('best / worst section', () => {
    /** ModalSheet moves itself to <body>, so its content is queried from the document. */
    function parts() {
      return {
        reveal: document.querySelector<HTMLButtonElement>('button[aria-controls="run-form-more"]')!,
        pros: () => document.querySelector('#run-form-pros'),
      };
    }

    it('is collapsed behind a visible toggle row for a new run, and opens on click', () => {
      const { fixture } = setup({ mode: 'create', gameId: 1, navigateOnCreate: false });
      const { reveal, pros } = parts();
      expect(reveal.textContent).toContain('runForm.bestWorst');
      expect(reveal.getAttribute('aria-expanded')).toBe('false');
      expect(pros()).toBeNull();

      reveal.click();
      fixture.detectChanges();
      expect(reveal.getAttribute('aria-expanded')).toBe('true');
      expect(pros()).not.toBeNull();
    });

    it('starts expanded when the edited run already has best / worst content', () => {
      setup({ mode: 'edit', experience: experience({ gameId: 1, cons: 'Backtracking' }) });
      const { reveal, pros } = parts();
      expect(reveal.getAttribute('aria-expanded')).toBe('true');
      expect(pros()).not.toBeNull();
    });
  });

  describe('ONLINE games', () => {
    it('are left out of the game picker of a new run', () => {
      const { form } = setup({ mode: 'create', navigateOnCreate: true });
      expect(form.games()?.map((g) => g.name)).toEqual(['COD', 'Zelda']);
    });

    it('opening a new run for one explains why and shows the game page instead', () => {
      const { navigate } = setup({ mode: 'create', gameId: 2, navigateOnCreate: false });
      expect(toast.show).toHaveBeenCalledWith('game.onlineNoRuns', 'info');
      expect(launcher.close).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/games', 2]);
    });

    it('existing runs can still be edited', () => {
      const { navigate } = setup({ mode: 'edit', experience: experience({ gameId: 2, runLabel: 'Season 1' }) });
      expect(launcher.close).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(toast.show).not.toHaveBeenCalled();
    });
  });

  describe('hint under the hours', () => {
    it('shows the note the opener asked for on a new run', () => {
      setup({ mode: 'create', gameId: 3, navigateOnCreate: false, hintKey: 'runForm.importedHoursHint.steam' });
      expect(document.body.textContent).toContain('runForm.importedHoursHint.steam');
    });

    it('shows nothing when no note was asked for', () => {
      setup({ mode: 'create', gameId: 3, navigateOnCreate: false });
      expect(document.body.textContent).not.toContain('runForm.importedHoursHint');
    });
  });

  describe('rating scale', () => {
    it('shows the stored rating on the scale and validates on it', () => {
      ratingScale = '100';
      const { form } = setup({ mode: 'edit', experience: experience({ gameId: 1, rating: 8.75 }) });
      const rating = form.form.controls.rating;
      expect(rating.value).toBe('87,5');
      expect(rating.valid).toBe(true);

      rating.setValue('92');
      expect(rating.valid).toBe(true);
      rating.setValue('100,5');
      expect(rating.valid).toBe(false);
    });

    it('accepts up to two decimals on 0–5', () => {
      ratingScale = '5';
      const { form } = setup({ mode: 'create', gameId: 1, navigateOnCreate: false });
      const rating = form.form.controls.rating;
      rating.setValue('4,25');
      expect(rating.valid).toBe(true);
      rating.setValue('6');
      expect(rating.valid).toBe(false);
    });
  });
});
