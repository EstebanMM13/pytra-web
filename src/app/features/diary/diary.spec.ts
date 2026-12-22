import { Component, input, output } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { DiaryService } from '../../core/services/diary.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { todayIso } from '../../shared/utils/run-dates';
import { Diary } from './diary';
import { DiaryDayEditor } from './diary-day-editor';
import { buildMonthGrid, gridRange, longDayLabel, monthOf, shiftMonth } from './diary.logic';

@Component({ selector: 'app-navbar', template: '' })
class NavbarStub {}

@Component({ selector: 'app-diary-day-editor', template: '' })
class EditorStub {
  readonly date = input.required<string>();
  readonly presetGame = input<number | null>(null);
  readonly saved = output<{ date: string; day: null }>();
  readonly closed = output<void>();
}

describe('Diary', () => {
  function setup(date: string | null = null) {
    const today = todayIso();
    const queryParams = new BehaviorSubject(convertToParamMap(date ? { date } : {}));
    const diary = {
      findRange: vi.fn((_from: string, _to: string): Observable<unknown[]> =>
        of([
          {
            date: today,
            note: null,
            totalHours: 4,
            games: [{ gameId: 1, gameName: 'Hades', hours: 4 }],
          },
        ]),
      ),
    };
    TestBed.configureTestingModule({
      imports: [Diary],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: DiaryService, useValue: diary },
        { provide: StatsService, useValue: { getYears: () => of([]) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams } },
      ],
    });
    TestBed.overrideComponent(Diary, {
      remove: { imports: [Navbar, DiaryDayEditor] },
      add: { imports: [NavbarStub, EditorStub] },
    });
    const fixture = TestBed.createComponent(Diary);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, diary, today, queryParams };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows the current month grid with today marked and coloured by its hours', () => {
    const { el, diary, today } = setup();
    const month = monthOf(today)!;
    const range = gridRange(month.year, month.month);

    expect(diary.findRange).toHaveBeenCalledWith(range.from, range.to);
    // Only the weeks the month needs (4 to 6).
    const weeks = buildMonthGrid(month.year, month.month, [], today).length;
    expect(el.querySelectorAll('[data-calendar] > div')).toHaveLength(weeks);
    expect(el.querySelectorAll('[data-calendar] button')).toHaveLength(weeks * 7);
    const cell = el.querySelector<HTMLButtonElement>(`[data-date="${today}"]`)!;
    expect(cell.getAttribute('aria-current')).toBe('date');
    expect(cell.getAttribute('data-level')).toBe('3');
    expect(el.querySelectorAll('[data-month-day]')).toHaveLength(1);
    expect(el.querySelector('app-diary-day-editor')).toBeNull();
  });

  it('jumps to the month picked from the title', () => {
    const { fixture, el, diary, today } = setup();
    const click = (selector: string) => {
      document.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    const year = monthOf(today)!.year - 2;
    document.body.appendChild(el);
    click('[data-month-picker-button]');
    click(`[data-pick-year="${year}"]`);
    click('[data-pick-month="5"]');
    const range = gridRange(year, 5);
    expect(diary.findRange).toHaveBeenLastCalledWith(range.from, range.to);
    expect(el.querySelector('[data-month-title]')!.textContent).toContain(String(year));
  });

  it('keeps the days of the month in a list that scrolls inside past six rows', () => {
    const { el } = setup();
    const list = el.querySelector('[data-month-days]')!;
    expect(list.classList).toContain('scroll-list');
    expect(list.classList).toContain('max-h-[424px]');
    expect(list.querySelectorAll('[data-month-day]')).toHaveLength(1);
  });

  it('frames the days of the month in a card as tall as the calendar beside it, after it on mobile', () => {
    const { el } = setup();
    const card = el.querySelector('section[data-month-days-card]')!;
    expect(card.classList).toContain('card-glass');
    // From lg the card fills the calendar's row without growing it; its list scrolls in the rest.
    expect(card.classList).toContain('lg:h-0');
    expect(card.classList).toContain('lg:min-h-full');
    expect(card.querySelector('[data-month-days]')!.classList).toContain('lg:flex-1');
    expect(card.querySelector('app-section-header')!.textContent).toContain('1');
    // Stacked on mobile, the calendar comes first.
    expect(card.className).not.toContain('order-first');
    const calendar = el.querySelector('[data-calendar]')!;
    expect(calendar.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('labels the legend colours with their hour ranges', () => {
    const { fixture, el } = setup();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      diary: {
        calendar: {
          legend: { none: 'Nada', under: '< {{max}} h', range: '{{min}}–{{max}} h', over: '{{min}} h o más' },
        },
      },
    });
    translate.use('es');
    fixture.detectChanges();

    const entries = Array.from(el.querySelectorAll('[data-legend] li')).map((li) => li.textContent!.trim());
    expect(entries).toEqual(['Nada', '< 2 h', '2–3,5 h', '3,5–5 h', '5 h o más']);
  });

  it('opens the editor of the day given in the URL, and a tapped day through the URL', () => {
    const { fixture, el, today } = setup(todayIso());
    expect(el.querySelector('app-diary-day-editor')).not.toBeNull();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>(`[data-date="${today}"]`)!.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { date: today } }),
    );
  });

  it('hands the game given in the URL to the day editor, ignoring an invalid one', () => {
    const { fixture, queryParams, today } = setup();
    const editor = () => fixture.debugElement.query(By.directive(EditorStub)).componentInstance as EditorStub;

    queryParams.next(convertToParamMap({ date: today, game: '7' }));
    fixture.detectChanges();
    expect(editor().date()).toBe(today);
    expect(editor().presetGame()).toBe(7);

    queryParams.next(convertToParamMap({ date: today, game: 'abc' }));
    fixture.detectChanges();
    expect(editor().presetGame()).toBeNull();
  });

  it('opens the month given in the URL without opening a day', () => {
    const { fixture, el, diary, queryParams } = setup();
    queryParams.next(convertToParamMap({ month: '2024-03' }));
    fixture.detectChanges();
    const range = gridRange(2024, 3);
    expect(diary.findRange).toHaveBeenLastCalledWith(range.from, range.to);
    expect(el.querySelector('app-diary-day-editor')).toBeNull();
  });

  it('fades the days of other months to a faint number without cell background, hours or colour', () => {
    const { fixture, el, diary, queryParams } = setup();
    const range = gridRange(2024, 3);
    diary.findRange.mockReturnValue(
      of([
        { date: range.from, note: null, totalHours: 4, games: [{ gameId: 1, gameName: 'Hades', hours: 4 }] },
        { date: '2024-03-05', note: null, totalHours: 4, games: [{ gameId: 1, gameName: 'Hades', hours: 4 }] },
      ]),
    );
    queryParams.next(convertToParamMap({ month: '2024-03' }));
    fixture.detectChanges();

    const outside = el.querySelector<HTMLButtonElement>(`[data-date="${range.from}"]`)!;
    expect(outside.getAttribute('data-kind')).toBe('outside');
    expect(outside.textContent!.trim()).toBe(String(Number(range.from.slice(8))));
    expect(outside.className).not.toContain('--pt-brand');
    expect(outside.className).not.toContain('bg-hover');
    expect(outside.className).toContain('bg-transparent');
    expect(outside.className).toContain('opacity-30');
    expect(outside.className).not.toContain('border-dashed');
    const inside = el.querySelector<HTMLButtonElement>('[data-date="2024-03-05"]')!;
    expect(inside.getAttribute('data-kind')).toBe('day');
    expect(inside.textContent).toMatch(/4/);
    expect(inside.className).toContain('--pt-brand');
    expect(inside.className).not.toContain('opacity-30');
  });

  it('shows the days of the month still to come with a dashed outline, readable and without hover', () => {
    const { fixture, el, today } = setup();
    el.querySelector<HTMLButtonElement>('button[aria-label="diary.calendar.next"]')!.click();
    fixture.detectChanges();
    // The 15th of next month is always past tomorrow.
    const next = shiftMonth(monthOf(today)!.year, monthOf(today)!.month, 1);
    const future = el.querySelector<HTMLButtonElement>(
      `[data-date="${next.year}-${String(next.month).padStart(2, '0')}-15"]`,
    )!;
    expect(future.disabled).toBe(true);
    expect(future.getAttribute('data-kind')).toBe('future');
    expect(future.className).toContain('border-dashed');
    expect(future.className).toContain('border-border');
    expect(future.className).toContain('text-text-3');
    expect(future.className).not.toContain('hover:outline-brand');
    expect(future.className).not.toMatch(/(^|\s)(disabled:)?opacity-/);
  });

  it('shows the games of a day in its cell and names them in its label', () => {
    const { fixture, el, diary, queryParams } = setup();
    diary.findRange.mockReturnValue(
      of([
        {
          date: '2024-03-05',
          note: null,
          totalHours: 6,
          games: [
            { gameId: 1, gameName: 'Marvel Rivals', coverImageUrl: null, hours: 3 },
            { gameId: 2, gameName: 'Hades II', coverImageUrl: null, hours: 2 },
            { gameId: 3, gameName: 'Resident Evil 2', coverImageUrl: null, hours: 1 },
          ],
        },
      ]),
    );
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      diary: { calendar: { dayWithGames: '{{day}}: {{hours}} · {{games}}' } },
    });
    translate.use('es');
    queryParams.next(convertToParamMap({ month: '2024-03' }));
    fixture.detectChanges();

    const cell = el.querySelector<HTMLButtonElement>('[data-date="2024-03-05"]')!;
    expect(cell.getAttribute('aria-label')).toBe(
      `${longDayLabel('2024-03-05', 'es-ES')}: 6 h · Marvel Rivals, Hades II, Resident Evil 2`,
    );
    // Up to two mini covers from md, up to three colour dots below it.
    expect(cell.querySelectorAll('[data-cell-covers] app-game-cover')).toHaveLength(2);
    expect(cell.querySelectorAll('[data-cell-dots] > span')).toHaveLength(3);
    // The dots get their own row under the day number: beside a two-digit day they overflowed narrow cells.
    expect(cell.querySelector('[data-cell-dots]')!.parentElement).toBe(cell);
  });

  it('sums up the month: hours, days played, most played game and the hours split per game', () => {
    const { fixture, el, today } = setup();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { diary: { summary: { playedOf: '{{played}} de {{days}}' } } });
    translate.use('es');
    fixture.detectChanges();

    const month = monthOf(today)!;
    const days = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
    const summary = el.querySelector('[data-month-summary]')!;
    expect(summary.querySelector('[data-summary-hours]')!.textContent).toContain('4 h');
    expect(summary.querySelector('[data-summary-days]')!.textContent).toContain(`1 de ${days}`);
    expect(summary.querySelector('[data-summary-top]')!.textContent).toContain('Hades');
    expect(summary.querySelectorAll('[data-split-segment]')).toHaveLength(1);
    expect(el.querySelector('[data-month-total]')).toBeNull();
    expect(el.querySelector('[data-empty-month]')).toBeNull();
  });

  it('offers a way out of an empty month: log today and go to the last logged day', () => {
    const { fixture, el, diary, today } = setup();
    const month = monthOf(today)!;
    const previous = shiftMonth(month.year, month.month, -1);
    const lastDay = `${previous.year}-${String(previous.month).padStart(2, '0')}-10`;
    diary.findRange.mockImplementation((from: string) =>
      of(
        from === gridRange(month.year, month.month).from
          ? []
          : [{ date: lastDay, note: null, totalHours: 2, games: [{ gameId: 1, gameName: 'Hades', hours: 2 }] }],
      ),
    );
    el.querySelector<HTMLButtonElement>('button[aria-label="diary.calendar.next"]')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button[aria-label="diary.calendar.previous"]')!.click();
    fixture.detectChanges();

    const empty = el.querySelector('[data-empty-month]')!;
    expect(empty.textContent).toContain('diary.summary.empty');
    expect(el.querySelector('[data-month-summary]')).toBeNull();
    // The calendar is still shown below.
    expect(el.querySelector('[data-calendar] button')).not.toBeNull();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    empty.querySelector<HTMLButtonElement>('[data-empty-log-today]')!.click();
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { date: today } }));
    const last = empty.querySelector<HTMLButtonElement>('[data-last-logged]')!;
    expect(last.textContent).toContain('diary.summary.lastLogged');
    last.click();
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { date: lastDay } }));
  });

  it('leaves out "log today" in another empty month and the last day when there is none', () => {
    const { fixture, el, diary } = setup();
    diary.findRange.mockReturnValue(of([]));
    el.querySelector<HTMLButtonElement>('button[aria-label="diary.calendar.previous"]')!.click();
    fixture.detectChanges();
    const empty = el.querySelector('[data-empty-month]')!;
    expect(empty).not.toBeNull();
    expect(empty.querySelector('[data-empty-log-today]')).toBeNull();
    expect(empty.querySelector('[data-last-logged]')).toBeNull();
  });

  it('moves between months', () => {
    const { fixture, el, diary } = setup();
    el.querySelector<HTMLButtonElement>('button[aria-label="diary.calendar.previous"]')!.click();
    fixture.detectChanges();
    expect(diary.findRange).toHaveBeenCalledTimes(2);
    // Back on another month: the "today" shortcut appears.
    expect(
      [...el.querySelectorAll('button')].some(
        (b) => b.textContent!.trim() === 'diary.calendar.today',
      ),
    ).toBe(true);
  });
});
