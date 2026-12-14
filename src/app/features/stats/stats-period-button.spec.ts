import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { StatsPeriodButton } from './stats-period-button';

@Component({
  imports: [StatsPeriodButton],
  template: `<app-stats-period-button [year]="year()" [years]="years()" />`,
})
class Host {
  readonly year = signal<number | null>(null);
  readonly years = signal<number[] | null>([2026, 2025, 2023]);
}

describe('StatsPeriodButton', () => {
  function setup(wide: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide, media: query }));
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        {
          provide: StatsService,
          useValue: { getByYear: () => of([{ year: 2026, totalHours: 12.5 }, { year: 2025, totalHours: 310 }]) },
        },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = () => el.querySelector<HTMLButtonElement>('[data-period-button]')!;
    const open = () => {
      button().click();
      fixture.detectChanges();
    };
    return { fixture, el, button, open, navigate };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('app-modal-sheet').forEach((sheet) => sheet.remove());
    TestBed.resetTestingModule();
  });

  const optionKeys = (root: ParentNode) => [...root.querySelectorAll('[data-period-option]')].map((o) => o.getAttribute('data-period-option'));

  it('says the period: all time on the brand tint, a year in mono on the gold tint, as a dialog trigger', () => {
    const { fixture, button } = setup(true);
    expect(button().getAttribute('aria-haspopup')).toBe('dialog');
    expect(button().getAttribute('aria-label')).toBe('stats.period.button');
    expect(button().className).toContain('bg-brand-tint');
    expect(button().textContent).toContain('stats.period.all');
    expect(button().textContent).toContain('stats.period.short');
    fixture.componentInstance.year.set(2025);
    fixture.detectChanges();
    expect(button().className).toContain('bg-gold-tint');
    expect(button().className).toContain('font-mono');
    expect(button().textContent!.trim()).toBe('2025');
  });

  it('opens a popover on wide screens: all time first, then each year with its hours, the active one checked', () => {
    const { el, open, button, fixture } = setup(true);
    fixture.componentInstance.year.set(2025);
    fixture.detectChanges();
    open();
    const popover = el.querySelector('[data-period-popover]')!;
    expect(popover.getAttribute('role')).toBe('dialog');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(optionKeys(popover)).toEqual(['all', '2026', '2025', '2023']);
    const hours = [...popover.querySelectorAll('[data-period-option]')].map((o) => o.querySelector('[data-period-hours]')?.textContent ?? null);
    expect(hours[0]).toBeNull();
    expect(hours[1]).not.toBeNull();
    expect(hours[3]).toBeNull(); // no hours known for 2023
    expect(popover.querySelector('[aria-current="true"]')!.getAttribute('data-period-option')).toBe('2025');
    expect(popover.querySelectorAll('[data-period-check]')).toHaveLength(1);
    expect(popover.querySelector('[aria-current="true"] [data-period-check]')).not.toBeNull();
    expect(document.querySelector('app-modal-sheet')).toBeNull();
  });

  it('opens a sheet on phones with the same options', () => {
    const { el, open } = setup(false);
    open();
    expect(el.querySelector('[data-period-popover]')).toBeNull();
    const sheet = document.querySelector('app-modal-sheet')!;
    expect(optionKeys(sheet)).toEqual(['all', '2026', '2025', '2023']);
    expect(sheet.querySelector('[aria-current="true"]')!.getAttribute('data-period-option')).toBe('all');
  });

  it('picks a period changing only ?year= in a new history entry, then closes', () => {
    const { el, open, navigate, fixture } = setup(true);
    open();
    el.querySelector<HTMLButtonElement>('[data-period-option="2023"]')!.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { year: 2023 },
      queryParamsHandling: 'merge',
      preserveFragment: true,
    });
    expect(navigate.mock.calls[0][1]).not.toHaveProperty('replaceUrl');
    expect(el.querySelector('[data-period-popover]')).toBeNull();

    fixture.componentInstance.year.set(2023);
    fixture.detectChanges();
    open();
    el.querySelector<HTMLButtonElement>('[data-period-option="all"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { year: null } }));
  });

  it('closes the popover on Escape, giving the focus back to the button, and on a click outside', () => {
    const { el, open, button, fixture } = setup(true);
    open();
    el.querySelector('[data-period-popover]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[data-period-popover]')).toBeNull();
    expect(document.activeElement).toBe(button());

    open();
    document.body.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-period-popover]')).toBeNull();
  });
});
