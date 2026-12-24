import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { EMPTY, Observable, of, throwError } from 'rxjs';
import { UnlockedAchievement } from '../../core/models/achievement.model';
import { AchievementService } from '../../core/services/achievement.service';
import { GameService } from '../../core/services/game.service';
import { SagaService } from '../../core/services/saga.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { AchievementsPage } from './achievements-page';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

const COLLECTOR: UnlockedAchievement = { id: 'collector25', unlockedAt: '2026-11-01T10:00:00' };

describe('AchievementsPage', () => {
  function setup({ stored = [] as UnlockedAchievement[], recorded = EMPTY as Observable<UnlockedAchievement[]>, fails = false } = {}) {
    const achievementService = { getUnlocked: () => of(stored), recordNew: vi.fn(() => recorded) };
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: GameService, useValue: { findAll: () => (fails ? throwError(() => new Error('down')) : of([])) } },
        { provide: SagaService, useValue: { findAll: () => of([]) } },
        { provide: StatsService, useValue: { getSummary: () => of(null), getByYear: () => throwError(() => new Error('years')) } },
        { provide: AchievementService, useValue: achievementService },
      ],
    });
    TestBed.overrideComponent(AchievementsPage, { remove: { imports: [Navbar] }, add: { imports: [NavbarStub] } });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { achievements: { unlockedOn: 'Conseguido el {{date}}', count: '{{unlocked}} de {{total}}' } });
    translate.use('es');
    const fixture = TestBed.createComponent(AchievementsPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const pick = (label: string) => {
      [...el.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent?.includes(label))!.click();
      fixture.detectChanges();
    };
    return { el, pick, achievementService, badges: () => el.querySelectorAll('app-achievement-badge').length };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows every badge by category, with the overall progress', () => {
    const { el, badges } = setup({ stored: [COLLECTOR] });
    const total = badges();

    expect(total).toBeGreaterThan(30);
    expect(el.querySelectorAll('[data-category]').length).toBeGreaterThan(5);
    expect(el.querySelector('[data-achievements-count]')?.textContent?.trim()).toBe(`1 de ${total}`);
    expect(el.querySelector('header [role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(String(Math.round(100 / total)));
  });

  it('keeps a stored achievement unlocked and shows its unlock date', () => {
    const { el } = setup({ stored: [COLLECTOR] });
    expect(el.textContent).toContain('Conseguido el 1 nov 2026');
  });

  it('records the unlocks and shows the dates the API answers with', () => {
    const { el, achievementService } = setup({
      stored: [COLLECTOR],
      recorded: of([COLLECTOR, { id: 'runs10', unlockedAt: '2026-12-02T10:00:00' }]),
    });

    expect(achievementService.recordNew).toHaveBeenCalledTimes(1);
    const [list, stored] = achievementService.recordNew.mock.calls[0] as unknown as [{ id: string; unlocked: boolean }[], UnlockedAchievement[]];
    expect(list.find((a) => a.id === 'collector25')?.unlocked).toBe(true);
    expect(stored).toEqual([COLLECTOR]);
    expect(el.textContent).toContain('Conseguido el 2 dic 2026');
  });

  it('filters unlocked and locked badges', () => {
    const { el, pick, badges } = setup({ stored: [COLLECTOR] });
    const total = badges();

    pick('achievements.filter.unlocked');
    expect(badges()).toBe(1);
    pick('achievements.filter.locked');
    expect(badges()).toBe(total - 1);
    expect(el.textContent).not.toContain('Conseguido el');
  });

  it('says so when nothing is unlocked yet', () => {
    const { el, pick } = setup();
    pick('achievements.filter.unlocked');
    expect(el.textContent).toContain('achievements.noneUnlocked');
  });

  it('records nothing when the library could not load', () => {
    const { el, achievementService } = setup({ fails: true });
    expect(el.textContent).toContain('common.noData');
    expect(achievementService.recordNew).not.toHaveBeenCalled();
  });
});
