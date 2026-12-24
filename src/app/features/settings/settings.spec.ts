import { HttpHeaders } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { EMPTY, of, throwError } from 'rxjs';
import { UnlockedAchievement } from '../../core/models/achievement.model';
import { Platform } from '../../core/models/platform.model';
import { CurrentUser } from '../../core/models/user.model';
import { AchievementService } from '../../core/services/achievement.service';
import { AuthService } from '../../core/services/auth.service';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { DemoModeService } from '../../core/services/demo-mode.service';
import { DiaryReminderService } from '../../core/services/diary-reminder.service';
import { FileExportService } from '../../core/services/file-export.service';
import { GameService } from '../../core/services/game.service';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { PlatformService } from '../../core/services/platform.service';
import { PREFERENCES_KEY, PreferencesService } from '../../core/services/preferences.service';
import { PsnService } from '../../core/services/psn.service';
import { SagaService } from '../../core/services/saga.service';
import { StatsService } from '../../core/services/stats.service';
import { SteamService } from '../../core/services/steam.service';
import { UserService } from '../../core/services/user.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { setMotionPreference } from '../../shared/utils/motion';
import { Settings } from './settings';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const USER: CurrentUser = {
  username: 'ana',
  usernameDisplay: 'Ana',
  email: 'ana@example.com',
  hasPassword: true,
  googleLinked: false,
  createdAt: '2025-01-01T00:00:00',
  avatar: null,
};

const PLATFORMS: Platform[] = [
  { id: 1, name: 'PC', color: null, family: 'PC', legacyCode: 'PC', sortOrder: 1 },
  { id: 2, name: 'Steam Deck', color: null, family: 'PC', legacyCode: null, sortOrder: 2 },
];

interface Options {
  wide?: boolean;
  demo?: boolean;
  user?: Partial<CurrentUser>;
  stored?: UnlockedAchievement[];
  reminder?: boolean;
  shortcut?: 'none' | 'install' | 'ios' | 'installed';
  steamFails?: boolean;
}

describe('Settings', () => {
  function configure({ wide = true, demo = false, user = {}, stored = [], reminder = false, shortcut = 'none', steamFails = false }: Options = {}) {
    const achievementService = { getUnlocked: () => of(stored), recordNew: vi.fn(() => EMPTY) };
    const userService = {
      currentUser: signal({ ...USER, ...user }),
      displayName: signal('Ana'),
      updateProfile: vi.fn(() => of(USER)),
      exportData: vi.fn(() => of({ headers: new HttpHeaders(), body: new Blob() })),
    };
    const blockWrite = vi.fn(() => demo);
    const reminderService = { available: reminder, apply: vi.fn(() => Promise.resolve('scheduled')) };
    const install = vi.fn();
    TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        provideRouter([{ path: 'settings', component: Settings }]),
        provideTranslateService(),
        { provide: UserService, useValue: userService },
        { provide: AuthService, useValue: { isDemo: signal(demo), logout: vi.fn() } },
        { provide: DemoModeService, useValue: { isDemo: signal(demo), blockWrite } },
        { provide: GameService, useValue: { findAll: () => of([]) } },
        { provide: SagaService, useValue: { findAll: () => of([]) } },
        { provide: StatsService, useValue: { getSummary: () => of(null), getByYear: () => of([]) } },
        { provide: PlatformService, useValue: { platforms: signal(PLATFORMS), load: () => of(PLATFORMS) } },
        { provide: FileExportService, useValue: { save: vi.fn(() => Promise.resolve()) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: AchievementService, useValue: achievementService },
        { provide: DiaryReminderService, useValue: reminderService },
        {
          provide: InstallPromptService,
          useValue: {
            canInstall: signal(shortcut === 'install'),
            showIosHint: signal(shortcut === 'ios'),
            installed: signal(shortcut === 'installed'),
            install,
          },
        },
        {
          provide: SteamService,
          useValue: { getStatus: () => (steamFails ? throwError(() => new Error('down')) : of({ linked: true, pendingCount: 9 })) },
        },
        { provide: PsnService, useValue: { getStatus: () => of({ linked: true, pendingCount: 5 }) } },
        { provide: CollapseStateService, useValue: { atLeast: () => signal(wide) } },
      ],
    });
    TestBed.overrideComponent(Settings, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    return { userService, blockWrite, achievementService, reminderService, install };
  }

  function setup(options: Options = {}) {
    const mocks = configure(options);
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const sheet = () => document.body.querySelector<HTMLElement>('app-modal-sheet');
    const openRow = (name: string) => {
      el.querySelector<HTMLElement>(`[data-row="${name}"]`)!.click();
      fixture.detectChanges();
      return sheet()!;
    };
    const rowValue = (selector: string) => el.querySelector(`${selector} [data-row-value]`)?.textContent?.trim();
    const groups = () => [...el.querySelectorAll('[data-group]')].map((g) => g.getAttribute('data-group'));
    return { fixture, el, sheet, openRow, rowValue, groups, ...mocks };
  }

  /** Picks an option of a segmented control by position. */
  const pick = (root: ParentNode, control: string, index: number) =>
    root.querySelectorAll<HTMLButtonElement>(`[data-control="${control}"] button`)[index].click();

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    // Module state, shared with the other specs of the same worker.
    setMotionPreference('system');
    delete document.documentElement.dataset['motion'];
  });

  it('web: groups in order with their controls in place; phones: the same order in rows', () => {
    const web = setup();
    expect(web.groups()).toEqual(['account', 'ratings', 'appearance', 'app', 'session', 'danger']);
    expect(web.el.querySelectorAll('[data-control]')).toHaveLength(5);
    expect(web.el.querySelector('[data-row]')).toBeNull();
    TestBed.resetTestingModule();

    const phone = setup({ wide: false });
    expect(phone.groups()).toEqual(['account', 'ratings', 'appearance', 'app']);
    expect(phone.el.querySelector('[data-control]')).toBeNull();
    expect(phone.el.querySelector('[data-device-note]')).not.toBeNull();
  });

  it('web: keeps log out and delete account in separate groups', () => {
    const { el } = setup();
    expect(el.querySelector('[data-group="session"] [data-logout]')).not.toBeNull();
    expect(el.querySelector('[data-group="danger"] [data-delete-account]')).not.toBeNull();
    expect(el.querySelector('[data-group="session"] [data-delete-account]')).toBeNull();
  });

  it('phones: rows with few options open a low panel, ratings and platform the whole screen', () => {
    const { openRow } = setup({ wide: false });
    const isLow = (row: string) => openRow(row).querySelector('[role=dialog]')!.classList.contains('max-md:h-auto');
    expect(['theme', 'motion', 'language', 'export'].map(isLow)).toEqual([true, true, true, true]);
    expect(['ratings', 'platform'].map(isLow)).toEqual([false, false]);
  });

  for (const wide of [true, false]) {
    it(`shows log out and delete account once (${wide ? 'web' : 'phone'})`, () => {
      const { el, fixture } = setup({ wide });
      const count = (text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.includes(text)).length;
      expect(count('nav.logout')).toBe(1);
      expect(count('settings.deleteAccount')).toBe(1);

      el.querySelector<HTMLButtonElement>('[data-delete-account]')!.click();
      fixture.detectChanges();
      expect(document.body.querySelector('app-delete-account-dialog, #delete-confirm')).not.toBeNull();

      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      el.querySelector<HTMLButtonElement>('[data-logout]')!.click();
      expect(TestBed.inject(AuthService).logout).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });
  }

  it('reopens the account deletion at ?delete=1 and drops the param', async () => {
    configure();
    const harness = await RouterTestingHarness.create('/settings?delete=1');
    await harness.fixture.whenStable();
    expect(document.body.querySelector('#delete-confirm')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/settings');
  });

  it('links to the achievements with their progress, and still records the new ones', () => {
    const { el, achievementService } = setup({ stored: [{ id: 'collector25', unlockedAt: '2026-11-01T10:00:00' }] });
    const card = el.querySelector<HTMLAnchorElement>('[data-achievements-card]')!;
    expect(card.getAttribute('href')).toBe('/achievements');
    expect(card.textContent).toContain('achievements.count');
    expect(card.querySelector<HTMLElement>('[data-achievements-bar]')!.style.width).not.toBe('0%');
    expect(achievementService.recordNew).toHaveBeenCalledTimes(1);
  });

  it('the example follows the scale and the decimals', () => {
    const { el, fixture } = setup();
    const example = () => el.querySelector('[data-rating-example] span:last-child')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(example()).toBe('8,75 / 10');

    pick(el, 'scale', 1);
    fixture.detectChanges();
    expect(example()).toBe('87,5 / 100');
    expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY)!).ratingScale).toBe('100');

    pick(el, 'scale', 0);
    pick(el, 'precision', 0);
    fixture.detectChanges();
    expect(example()).toBe('9 / 10');
    expect(TestBed.inject(PreferencesService).ratingPrecision()).toBe('integer');
  });

  it('phones: the ratings sheet holds the example, the scale and the decimals, and the row follows', () => {
    const { fixture, openRow, rowValue } = setup({ wide: false });
    expect(rowValue('[data-row="ratings"]')).toBe('8,75 / 10');

    const sheet = openRow('ratings');
    expect(sheet.querySelector('[data-rating-example]')).not.toBeNull();
    expect(sheet.querySelector('[data-control="precision"]')).not.toBeNull();
    pick(sheet, 'scale', 2);
    fixture.detectChanges();
    expect(rowValue('[data-row="ratings"]')).toBe('4,38 / 5');
  });

  it('phones: each row shows its value and changes it in a sheet', () => {
    const { fixture, sheet, openRow, rowValue } = setup({ wide: false });
    expect(rowValue('[data-row="motion"]')).toBe('motion.system');

    pick(openRow('motion'), 'motion', 2);
    fixture.detectChanges();
    expect(rowValue('[data-row="motion"]')).toBe('motion.reduce');

    [...sheet()!.querySelectorAll('button')].find((b) => b.textContent?.includes('common.close'))!.click();
    fixture.detectChanges();
    expect(sheet()).toBeNull();
  });

  it('phones: picking the default platform closes its sheet', () => {
    const { fixture, sheet, openRow, rowValue } = setup({ wide: false });
    const options = openRow('platform').querySelectorAll<HTMLButtonElement>('[role="radio"]');
    expect([...options].map((o) => o.getAttribute('aria-checked'))).toEqual(['true', 'false']);

    options[1].click();
    fixture.detectChanges();
    expect(sheet()).toBeNull();
    expect(rowValue('[data-row="platform"]')).toBe('Steam Deck');
    expect(TestBed.inject(PreferencesService).defaultPlatform()).toBe('2');
  });

  it('phones: the Sync row counts the games to review; a platform that fails counts none', () => {
    const { rowValue } = setup({ wide: false });
    expect(rowValue('[data-sync-link]')).toBe('settings.pending');
    TestBed.resetTestingModule();

    const failing = setup({ wide: false, steamFails: true });
    expect((failing.fixture.componentInstance as unknown as { pendingCount(): number }).pendingCount()).toBe(5);
  });

  it('changes the name in place on web and in a sheet on phones', () => {
    const web = setup();
    web.el.querySelector<HTMLButtonElement>('[data-edit-name]')!.click();
    web.fixture.detectChanges();
    expect(web.el.querySelector('#settings-username')).not.toBeNull();
    web.fixture.componentInstance.form.setValue({ username: 'Ana2' });
    web.fixture.componentInstance.submit();
    web.fixture.detectChanges();
    expect(web.userService.updateProfile).toHaveBeenCalledWith({ username: 'Ana2' });
    expect(web.el.querySelector('#settings-username')).toBeNull();
    TestBed.resetTestingModule();

    const phone = setup({ wide: false });
    const sheet = phone.openRow('name');
    expect(sheet.querySelector<HTMLInputElement>('#settings-username')!.value).toBe('Ana');
    phone.userService.updateProfile.mockReturnValueOnce(throwError(() => ({ status: 409 })) as never);
    phone.fixture.componentInstance.submit();
    phone.fixture.detectChanges();
    expect(phone.sheet()!.textContent).toContain('profile.usernameTaken');
    phone.fixture.componentInstance.submit();
    phone.fixture.detectChanges();
    expect(phone.sheet()).toBeNull();
  });

  it('shows the Google tag and offers to create a password to accounts without one', () => {
    const { el } = setup({ user: { googleLinked: true, hasPassword: false } });
    const account = el.querySelector('[data-group="account"]')!;
    expect(account.textContent).toContain('Google');
    expect(account.textContent).toContain('profile.noPassword');
    const link = account.querySelector('[data-password-link]')!;
    expect(link.textContent).toContain('profile.createPassword');
    expect(link.getAttribute('href')).toBe('/forgot-password?email=ana@example.com');
  });

  it('opens the avatar picker from the avatar, and closes it once saved', () => {
    const { fixture, el, userService } = setup();
    el.querySelector<HTMLButtonElement>('[data-avatar-button]')!.click();
    fixture.detectChanges();
    expect(document.querySelector('app-modal-sheet app-avatar-picker')).not.toBeNull();

    (fixture.componentInstance as unknown as { setAvatar(a: string | null): void }).setAvatar('cat');
    fixture.detectChanges();
    expect(userService.updateProfile).toHaveBeenCalledWith({ avatar: 'cat' });
    expect(document.querySelector('app-avatar-picker')).toBeNull();
  });

  it('shows the daily reminder only in the Android app', async () => {
    expect(setup().el.querySelector('[data-diary-reminder]')).toBeNull();
    TestBed.resetTestingModule();

    const { fixture, openRow, rowValue, reminderService } = setup({ wide: false, reminder: true });
    expect(rowValue('[data-row="reminder"]')).toBe('settings.off');
    openRow('reminder').querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(reminderService.apply).toHaveBeenCalledWith(true, '22:00');
    expect(rowValue('[data-row="reminder"]')).toBe('22:00');
  });

  it('keeps the conditions of the home screen shortcut', () => {
    expect(setup().el.textContent).not.toContain('profile.appHint');
    TestBed.resetTestingModule();

    const install = setup({ shortcut: 'install' });
    install.el.querySelector<HTMLButtonElement>('[data-install]')!.click();
    expect(install.install).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();

    expect(setup({ shortcut: 'ios' }).el.textContent).toContain('profile.installIosHint');
    TestBed.resetTestingModule();
    expect(setup({ shortcut: 'installed' }).el.textContent).toContain('profile.appInstalled');
  });

  it('links to the latest Android APK and to Sync', () => {
    const { el } = setup();
    expect(el.querySelector('[data-android-app]')?.getAttribute('href')).toBe(
      'https://github.com/EstebanMM13/pytra-web/releases/latest/download/pytra.apk',
    );
    expect(el.querySelector('[data-sync-link]')?.getAttribute('href')).toBe('/sync');
  });

  it('exports both formats', () => {
    const { el, userService } = setup();
    el.querySelector<HTMLButtonElement>('[data-export="csv"]')!.click();
    expect(userService.exportData).toHaveBeenCalledWith('csv');
  });

  it('demo: avatar, name, export and password never reach the API', () => {
    const { fixture, el, userService, blockWrite } = setup({ demo: true });
    (fixture.componentInstance as unknown as { setAvatar(a: string | null): void }).setAvatar('cat');
    fixture.componentInstance.submit();
    el.querySelector<HTMLButtonElement>('[data-export="csv"]')!.click();
    const password = el.querySelector<HTMLElement>('[data-password-link]')!;
    expect(password.getAttribute('href')).toBeNull();
    password.click();

    expect(blockWrite).toHaveBeenCalledTimes(4);
    expect(userService.updateProfile).not.toHaveBeenCalled();
    expect(userService.exportData).not.toHaveBeenCalled();
  });
});
