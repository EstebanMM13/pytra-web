import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AccessTokenService } from '../../../core/services/access-token.service';
import { AndroidAppService } from '../../../core/services/android-app.service';
import { AndroidUsageSyncService } from '../../../core/services/android-usage-sync.service';
import { AndroidUsageService } from '../../../core/services/android-usage.service';
import { DemoModeService } from '../../../core/services/demo-mode.service';
import { GameService } from '../../../core/services/game.service';
import { UsageStatsService } from '../../../core/services/usage-stats.service';
import { OtherConnections } from './other-connections';

describe('OtherConnections', () => {
  async function setup({ inAndroidApp = false, apkAvailable = true } = {}) {
    const usageStats = {
      isAvailable: vi.fn(() => Promise.resolve(inAndroidApp)),
      hasPermission: vi.fn(() => Promise.resolve(false)),
      listLaunchableApps: vi.fn(() => Promise.resolve([])),
      openPermissionSettings: vi.fn(() => Promise.resolve()),
    };
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: UsageStatsService, useValue: usageStats },
        { provide: AndroidUsageService, useValue: { getLinks: () => of([]) } },
        { provide: AndroidUsageSyncService, useValue: { resumed: signal(0), syncing: signal(false), lastSyncAt: signal(null) } },
        { provide: GameService, useValue: { findAll: () => of([]) } },
        { provide: DemoModeService, useValue: { isDemo: signal(false), blockWrite: () => false } },
        { provide: AccessTokenService, useValue: { list: () => of([]) } },
        {
          provide: AndroidAppService,
          useValue: { available: apkAvailable, url: 'https://apk.example/pytra.apk', labelKey: 'profile.downloadAndroidApp', open: vi.fn() },
        },
      ],
    });
    const fixture = TestBed.createComponent(OtherConnections);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('on the web explains that Android is set up from the app and links to its download', async () => {
    const { el } = await setup();

    expect(el.querySelector('[data-connection="android"]')?.textContent).toContain('sync.connections.androidHint');
    expect(el.querySelector('[data-download-android]')?.getAttribute('href')).toBe('https://apk.example/pytra.apk');
    expect(el.querySelector('[data-open-android]')).toBeNull();
  });

  it('offers no APK where it cannot be installed (iOS)', async () => {
    const { el } = await setup({ apkAvailable: false });
    expect(el.querySelector('[data-download-android]')).toBeNull();
  });

  it('inside the Android app opens the play time panel', async () => {
    const { fixture, el } = await setup({ inAndroidApp: true });
    expect(el.querySelector('[data-download-android]')).toBeNull();

    (el.querySelector('[data-open-android]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.body.querySelector('app-modal-sheet [data-grant-permission]')).not.toBeNull();
  });

  it('manages the Obsidian tokens in a sheet', async () => {
    const { fixture, el } = await setup();
    expect(document.body.querySelector('app-access-tokens')).toBeNull();

    (el.querySelector('[data-open-tokens]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(document.body.querySelector('app-modal-sheet app-access-tokens [data-token-new]')).not.toBeNull();
  });
});
