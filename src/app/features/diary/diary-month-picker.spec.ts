import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { DiaryMonthPicker } from './diary-month-picker';

describe('DiaryMonthPicker', () => {
  function setup({ wide = true, years = of([2026, 2021]) as Observable<number[]> } = {}) {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide, media: query }));
    TestBed.configureTestingModule({
      imports: [DiaryMonthPicker],
      providers: [provideTranslateService(), { provide: StatsService, useValue: { getYears: () => years } }],
    });
    const fixture = TestBed.createComponent(DiaryMonthPicker);
    fixture.componentRef.setInput('year', 2026);
    fixture.componentRef.setInput('month', 11);
    fixture.componentRef.setInput('title', 'noviembre de 2026');
    fixture.componentRef.setInput('max', '2026-12-17');
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('[data-month-picker-button]')!;
    const click = (selector: string) => {
      document.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    const open = () => click('[data-month-picker-button]');
    return { fixture, el, trigger, open, click, picked };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('app-modal-sheet').forEach((sheet) => sheet.remove());
    TestBed.resetTestingModule();
  });

  const years = () => [...document.querySelectorAll('[data-pick-year]')].map((b) => Number(b.getAttribute('data-pick-year')));
  const month = (m: number) => document.querySelector<HTMLButtonElement>(`[data-pick-month="${m}"]`)!;

  it('opens on the shown month, listing every year from the first with data', () => {
    const { trigger, open } = setup();
    expect(trigger.textContent).toContain('noviembre de 2026');
    expect(document.querySelector('[data-month-picker-popover]')).toBeNull();
    open();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(years()).toEqual([2026, 2025, 2024, 2023, 2022, 2021]);
    expect(document.querySelectorAll('[data-pick-month]')).toHaveLength(12);
    expect(month(11).getAttribute('aria-current')).toBe('true');
  });

  it('picks a month of another year and closes; the year alone changes nothing yet', () => {
    const { open, click, picked } = setup();
    open();
    click('[data-pick-year="2023"]');
    expect(picked).not.toHaveBeenCalled();
    expect(document.querySelector('[data-pick-month][aria-current]')).toBeNull();
    click('[data-pick-month="3"]');
    expect(picked).toHaveBeenCalledWith({ year: 2023, month: 3 });
    expect(document.querySelector('[data-month-picker-popover]')).toBeNull();
    // Reopened, it starts again from the shown month's year.
    open();
    expect(document.querySelector('[data-pick-year][aria-pressed="true"]')!.getAttribute('data-pick-year')).toBe('2026');
  });

  it('disables the months after the last diary date', () => {
    const { fixture, open, click } = setup();
    fixture.componentRef.setInput('max', '2026-11-20');
    fixture.detectChanges();
    open();
    expect(month(11).disabled).toBe(false);
    expect(month(12).disabled).toBe(true);
    click('[data-pick-year="2025"]');
    expect(month(12).disabled).toBe(false);
  });

  it('still offers the recent years when they cannot be loaded', () => {
    const { open } = setup({ years: throwError(() => new Error('offline')) });
    open();
    expect(years()).toEqual([2026, 2025, 2024, 2023]);
  });

  it('opens as a sheet on phones', () => {
    const { open, click, picked } = setup({ wide: false });
    open();
    expect(document.querySelector('[data-month-picker-popover]')).toBeNull();
    expect(document.querySelector('app-modal-sheet [data-pick-month]')).not.toBeNull();
    click('[data-pick-month="1"]');
    expect(picked).toHaveBeenCalledWith({ year: 2026, month: 1 });
    expect(document.querySelector('app-modal-sheet')).toBeNull();
  });

  it('closes on Escape, giving the focus back to the title, and on a click outside', () => {
    const { fixture, trigger, open } = setup();
    open();
    document
      .querySelector('[data-month-picker-popover]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.querySelector('[data-month-picker-popover]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    open();
    document.body.click();
    fixture.detectChanges();
    expect(document.querySelector('[data-month-picker-popover]')).toBeNull();
  });
});
