import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  Injector,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withInMemoryScrolling, withPreloading, withViewTransitions } from '@angular/router';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { routes } from './app.routes';
import { setUpScrollRestoration } from './core/scroll-restoration';
import { VIEW_TRANSITION_OPTIONS } from './core/view-transitions';
import { isNativePlatform } from './core/native-platform';
import { NativePreloading } from './core/native-preloading';
import { ThemeService } from './core/services/theme.service';
import { PreferencesService, applyLanguage } from './core/services/preferences.service';
import { AppUpdateService } from './core/services/app-update.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withViewTransitions(VIEW_TRANSITION_OPTIONS),
      // Android / iOS app: every page's code is loaded ahead, so a tap never waits for it.
      withPreloading(NativePreloading),
      // Scroll positions are restored by `setUpScrollRestoration`, which waits for the page's data.
      withInMemoryScrolling({ scrollPositionRestoration: 'disabled', anchorScrolling: 'enabled' }),
    ),
    // New pages open at the top; Back returns to where the page was left, once its content is back.
    provideAppInitializer(setUpScrollRestoration),
    // Native only, loaded on demand so the web's initial bundle skips it. Not awaited: the
    // deep-link listener registers in the background instead of delaying startup.
    provideAppInitializer(() => {
      if (!isNativePlatform()) return;
      const injector = inject(Injector);
      void import('./core/services/native-oauth.service')
        .then(({ NativeOAuthService }) => injector.get(NativeOAuthService).init())
        .catch((error: unknown) => console.error('Native deep links unavailable', error));
    }),
    // Android app: tapping the daily diary reminder opens today's diary day (loaded on demand too).
    provideAppInitializer(() => {
      if (!isNativePlatform()) return;
      const injector = inject(Injector);
      void import('./core/services/diary-reminder.service')
        .then(({ DiaryReminderService }) => injector.get(DiaryReminderService).init())
        .catch((error: unknown) => console.error('Diary reminder unavailable', error));
    }),
    // Android app: play time of linked phone games, synced on launch and on return to the foreground.
    provideAppInitializer(() => {
      if (!isNativePlatform()) return;
      const injector = inject(Injector);
      void import('./core/services/android-usage-sync.service')
        .then(({ AndroidUsageSyncService }) => injector.get(AndroidUsageSyncService).init())
        .catch((error: unknown) => console.error('Android usage sync unavailable', error));
    }),
    // The install prompt is caught by a tiny listener in main.ts; its service loads with the screens using it.
    provideAppInitializer(() => {
      inject(ThemeService);
    }),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideTranslateService({ lang: 'es', fallbackLang: 'es' }),
    ...provideTranslateHttpLoader({ prefix: '/i18n/', suffix: '.json' }),
    provideAppInitializer(() => applyLanguage(inject(TranslateService), inject(PreferencesService).language())),
    // PWA: production web only, registered after load / idle (see AppUpdateService).
    provideAppInitializer(() => inject(AppUpdateService).init()),
  ],
};
