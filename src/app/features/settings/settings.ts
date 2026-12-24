import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONS } from '../../shared/ui/icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { AchievementsStore } from '../../shared/achievements/achievements-store';
import { findPlatformByKey, groupPlatformsByFamily, platformNameKey } from '../../core/services/platform.logic';
import { PlatformService } from '../../core/services/platform.service';
import { PsnStatus } from '../../core/models/psn.model';
import { SteamStatus } from '../../core/models/steam.model';
import { ExportFormat } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { DemoModeService } from '../../core/services/demo-mode.service';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { AndroidAppService } from '../../core/services/android-app.service';
import { CollapseStateService } from '../../core/services/collapse-state.service';
import { DiaryReminderService, ReminderResult, parseReminderTime } from '../../core/services/diary-reminder.service';
import { FileExportService, filenameFromContentDisposition } from '../../core/services/file-export.service';
import {
  Language,
  PreferencesService,
  RatingPrecision,
  applyLanguage,
} from '../../core/services/preferences.service';
import { ThemePreference, ThemeService } from '../../core/services/theme.service';
import { formatDecimalInput } from '../../shared/utils/decimal-input';
import { RatingScale, formatScaledRating, ratingScaleMax } from '../../shared/utils/rating-scale';
import { PsnService } from '../../core/services/psn.service';
import { SteamService } from '../../core/services/steam.service';
import { UserService } from '../../core/services/user.service';
import { usernameValidators } from '../../core/validators/username';
import { Navbar } from '../../shared/navbar/navbar';
import { ToastService } from '../../shared/toast/toast.service';
import { Avatar } from '../../shared/ui/avatar';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented';
import { MotionPreference } from '../../shared/utils/motion';
import { Skeleton } from '../../shared/ui/skeleton';
import { AvatarPicker } from './avatar-picker';
import { DeleteAccountDialog } from './delete-account-dialog';
import { ModalSheet } from '../../shared/ui/modal-sheet';
import { SettingsField, SettingsGroup, SettingsRow } from './settings-layout';
import { avatarErrorKey, exportErrorKey, formatMemberSince } from './settings.logic';

/** Phones: the sheet a row opens to change its value. */
type SettingsSheet = 'ratings' | 'platform' | 'reminder' | 'theme' | 'motion' | 'language' | 'name' | 'android' | 'shortcut' | 'export';

/** Rating of the live example (8.75: shows what each scale and precision does to it). */
const EXAMPLE_RATING = 8.75;

const EXPORT_FALLBACK_NAME: Record<ExportFormat, string> = {
  csv: 'pytra-export.csv',
  markdown: 'pytra-export.md',
};

/**
 * `/settings`: account, ratings and runs, appearance, app and data. Web shows every control in its
 * group; phones show rows with the current value, each one opening a sheet with the same control.
 */
@Component({
  selector: 'app-settings',
  imports: [
    Navbar,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    Segmented,
    Skeleton,
    Avatar,
    AvatarPicker,
    DeleteAccountDialog,
    ModalSheet,
    LucideDynamicIcon,
    SettingsField,
    SettingsGroup,
    SettingsRow,
  ],
  providers: [AchievementsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
})
export class Settings {
  protected readonly icons = ICONS;
  // Read-only demo: every section is shown; its writes (and the export) stop at the demo toast.
  private readonly demoMode = inject(DemoModeService);
  protected readonly isDemo = this.demoMode.isDemo;
  protected readonly achievements = inject(AchievementsStore);
  /** md+: controls in place; below, rows that open a sheet. */
  protected readonly wide = inject(CollapseStateService).atLeast('md');
  protected readonly sheet = signal<SettingsSheet | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly userService = inject(UserService);
  private readonly authService = inject(AuthService);
  private readonly fileExport = inject(FileExportService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly theme = inject(ThemeService);
  protected readonly preferences = inject(PreferencesService);
  protected readonly installPrompt = inject(InstallPromptService);
  protected readonly androidApp = inject(AndroidAppService);
  /** Daily diary reminder: Android app only. */
  protected readonly reminder = inject(DiaryReminderService);
  protected readonly reminderBusy = signal(false);

  protected readonly themeOptions: SegmentedOption<ThemePreference>[] = [
    { value: 'dark', label: 'theme.dark' },
    { value: 'light', label: 'theme.light' },
    { value: 'system', label: 'theme.system' },
  ];
  protected readonly precisionOptions: SegmentedOption<RatingPrecision>[] = [
    { value: 'integer', label: '9' },
    { value: 'half', label: '9.5' },
    { value: 'hundredths', label: '9.25' },
  ];
  protected readonly scaleOptions: SegmentedOption<RatingScale>[] = [
    { value: '10', label: '0–10' },
    { value: '100', label: '0–100' },
    { value: '5', label: '0–5' },
  ];
  protected readonly motionOptions: SegmentedOption<MotionPreference>[] = [
    { value: 'system', label: 'motion.system' },
    { value: 'full', label: 'motion.full' },
    { value: 'reduce', label: 'motion.reduce' },
  ];
  protected readonly languageOptions: SegmentedOption<Language>[] = [
    { value: 'es', label: 'language.es' },
    { value: 'en', label: 'language.en' },
  ];
  private readonly platformService = inject(PlatformService);
  protected readonly platformGroups = computed(() => groupPlatformsByFamily(this.platformService.platforms() ?? []));
  /** Translation key for seeded names that have one, else the name itself (renders as-is). */
  protected readonly platformLabel = (name: string): string => platformNameKey(name) ?? name;
  /** Catalog id of the default platform preference (stored as id or old enum value). */
  protected readonly defaultPlatformId = computed(
    () => findPlatformByKey(this.platformService.platforms() ?? [], this.preferences.defaultPlatform())?.id ?? null,
  );

  protected readonly user = this.userService.currentUser;
  protected readonly displayName = this.userService.displayName;
  private readonly lang = computed(() => (this.translate.currentLang() === 'en' ? 'en' : 'es'));
  protected readonly memberSince = computed(() => formatMemberSince(this.user()?.createdAt, this.lang()));

  /** "Una nota de 8,75 se verá así": the example as every rating of the app is shown right now. */
  protected readonly exampleInput = computed(() => formatDecimalInput(EXAMPLE_RATING, this.lang()));
  protected readonly exampleRating = computed(() =>
    formatScaledRating(
      EXAMPLE_RATING,
      this.preferences.ratingScale(),
      this.preferences.ratingPrecision(),
      this.lang() === 'en' ? 'en-US' : 'es-ES',
    ),
  );
  protected readonly exampleMax = computed(() => `/ ${ratingScaleMax(this.preferences.ratingScale())}`);

  /** Current values of the phone rows, as translation keys. */
  protected readonly platformKey = computed(() => {
    const platform = findPlatformByKey(this.platformService.platforms() ?? [], this.preferences.defaultPlatform());
    return platform ? this.platformLabel(platform.name) : '—';
  });
  protected readonly themeKey = computed(() => `theme.${this.theme.preference()}`);
  protected readonly motionKey = computed(() => `motion.${this.preferences.motion()}`);
  protected readonly languageKey = computed(() => `language.${this.preferences.language()}`);

  /** The home screen shortcut only makes sense where the browser can add it, or already did. */
  protected readonly showShortcut = computed(
    () => this.installPrompt.canInstall() || this.installPrompt.showIosHint() || this.installPrompt.installed(),
  );

  /** Games to review of both platforms, for the phone row of Sync; 0 until known. */
  protected readonly pendingCount = signal(0);

  protected setLanguage(language: Language): void {
    this.preferences.setLanguage(language);
    applyLanguage(this.translate, language);
    if (this.reminder.available && this.preferences.diaryReminder()) {
      // Reschedule once the new language is loaded, so the notification text follows it.
      this.translate.use(language).subscribe({
        next: () => void this.reminder.apply(true, this.preferences.diaryReminderTime()),
        error: () => {},
      });
    }
  }

  protected async toggleReminder(): Promise<void> {
    if (this.reminderBusy()) return;
    const enable = !this.preferences.diaryReminder();
    this.reminderBusy.set(true);
    const result = await this.reminder.apply(enable, this.preferences.diaryReminderTime());
    this.reminderBusy.set(false);
    this.afterReminderChange(result, enable);
  }

  protected async setReminderTime(time: string): Promise<void> {
    if (!parseReminderTime(time) || time === this.preferences.diaryReminderTime()) return;
    const enabled = this.preferences.diaryReminder();
    this.preferences.setDiaryReminder(enabled, time);
    if (!enabled) return;
    this.reminderBusy.set(true);
    const result = await this.reminder.apply(true, time);
    this.reminderBusy.set(false);
    this.afterReminderChange(result, true);
  }

  private afterReminderChange(result: ReminderResult, enable: boolean): void {
    if (result === 'scheduled' || result === 'cancelled') {
      this.preferences.setDiaryReminder(enable);
      if (enable) this.toast.success(this.translate.instant('profile.reminder.scheduled', { time: this.preferences.diaryReminderTime() }));
      return;
    }
    // Refused or failed: nothing is scheduled, so the switch shows off.
    this.preferences.setDiaryReminder(false);
    this.toast.error(this.translate.instant(result === 'denied' ? 'profile.reminder.denied' : 'profile.reminder.failed'));
  }

  readonly form = this.fb.group({
    username: this.fb.control('', usernameValidators),
  });
  protected readonly editingName = signal(false);
  readonly submitting = signal(false);
  readonly errorKey = signal<string | null>(null);

  protected readonly savingAvatar = signal(false);
  /** The avatar picker sheet, opened from the avatar at the top. */
  protected readonly avatarOpen = signal(false);

  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly deleteOpen = signal(false);

  constructor() {
    this.platformService.load().subscribe({ error: () => {} });

    // Back from a Google re-login started by the delete dialog: reopen it to retry.
    if (this.route.snapshot.queryParamMap.get('delete') === '1') {
      this.deleteOpen.set(true);
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }

    if (!this.wide()) this.loadPendingCount(inject(SteamService), inject(PsnService));

    // Prefill once the profile is available (it loads asynchronously after the token is read).
    effect(() => {
      const user = this.user();
      const control = this.form.controls.username;
      if (user && !control.dirty) {
        control.setValue(user.usernameDisplay || user.username);
      }
    });
  }

  private loadPendingCount(steam: SteamService, psn: PsnService): void {
    const pending = (status: Observable<SteamStatus | PsnStatus>) =>
      status.pipe(
        map((s) => (s.linked ? s.pendingCount : 0)),
        catchError(() => of(0)),
      );
    forkJoin([pending(steam.getStatus()), pending(psn.getStatus())]).subscribe(([fromSteam, fromPsn]) =>
      this.pendingCount.set(fromSteam + fromPsn),
    );
  }

  /** The password page sends a reset email: not something a demo visitor may trigger. */
  protected onPasswordLink(): void {
    this.demoMode.blockWrite();
  }

  protected startEditName(): void {
    const user = this.user();
    this.form.reset({ username: user ? user.usernameDisplay || user.username : '' });
    this.errorKey.set(null);
    if (this.wide()) this.editingName.set(true);
    else this.sheet.set('name');
  }

  protected cancelEditName(): void {
    this.closeName();
    this.errorKey.set(null);
  }

  private closeName(): void {
    this.editingName.set(false);
    if (this.sheet() === 'name') this.sheet.set(null);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.demoMode.blockWrite()) {
      return;
    }

    this.submitting.set(true);
    this.errorKey.set(null);

    this.userService.updateProfile(this.form.getRawValue()).subscribe({
      next: (user) => {
        this.submitting.set(false);
        this.closeName();
        this.form.reset({ username: user.usernameDisplay || user.username });
        this.toast.success(this.translate.instant('profile.saved'));
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorKey.set(err.status === 409 ? 'profile.usernameTaken' : 'auth.errors.generic');
      },
    });
  }

  /** Saves the picked preset (null = initial); the navbar follows through the shared user state. */
  protected setAvatar(avatar: string | null): void {
    if (this.savingAvatar() || this.demoMode.blockWrite()) {
      return;
    }
    this.savingAvatar.set(true);
    this.userService.updateProfile({ avatar }).subscribe({
      next: () => {
        this.savingAvatar.set(false);
        this.avatarOpen.set(false);
        this.toast.success(this.translate.instant('profile.avatar.saved'));
      },
      error: (err) => {
        this.savingAvatar.set(false);
        this.toast.error(this.translate.instant(avatarErrorKey(err)));
      },
    });
  }

  protected setPlatform(value: string): void {
    if (findPlatformByKey(this.platformService.platforms() ?? [], value)) {
      this.preferences.setDefaultPlatform(value);
    }
  }

  /** Phones: picking a platform is the whole task of its sheet. */
  protected pickPlatform(id: number): void {
    this.setPlatform(String(id));
    this.sheet.set(null);
  }

  protected exportData(format: ExportFormat): void {
    if (this.exporting() || this.demoMode.blockWrite()) {
      return;
    }
    this.exporting.set(format);
    this.userService.exportData(format).subscribe({
      next: async (response) => {
        try {
          const filename = filenameFromContentDisposition(
            response.headers.get('Content-Disposition'),
            EXPORT_FALLBACK_NAME[format],
          );
          await this.fileExport.save(response.body ?? new Blob(), filename, this.translate.instant('profile.export.shareTitle'));
          this.toast.success(this.translate.instant('profile.export.done'));
        } catch {
          this.toast.error(this.translate.instant('profile.export.error'));
        } finally {
          this.exporting.set(null);
        }
      },
      error: (err) => {
        this.exporting.set(null);
        this.toast.error(this.translate.instant(exportErrorKey(err)));
      },
    });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
