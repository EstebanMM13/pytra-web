import { Component, input, output } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { DiaryService } from '../../core/services/diary.service';
import { StatsService } from '../../core/services/stats.service';
import { Navbar } from '../../shared/navbar/navbar';
import { todayIso } from '../../shared/utils/run-dates';
import { Diary } from './diary';
import { DiaryDayEditor } from './diary-day-editor';
import { gridRange, monthOf } from './diary.logic';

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
      findRange: vi.fn(() =>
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
    expect(el.querySelectorAll('[data-calendar] button')).toHaveLength(42);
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

  it('frames the days of the month in a card as tall as the calendar beside it, with their count', () => {
    const { el } = setup();
    const card = el.querySelector('section[data-month-days-card]')!;
    expect(card.classList).toContain('card-glass');
    // From lg the card fills the calendar's row without growing it; its list scrolls in the rest.
    expect(card.classList).toContain('lg:h-0');
    expect(card.classList).toContain('lg:min-h-full');
    expect(card.querySelector('[data-month-days]')!.classList).toContain('lg:flex-1');
    expect(card.querySelector('app-section-header')!.textContent).toContain('1');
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

  it('dims the days of other months without their hours or colour', () => {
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
    expect(outside.textContent!.trim()).toBe(String(Number(range.from.slice(8))));
    expect(outside.className).not.toContain('--pt-brand');
    expect(outside.className).toContain('opacity-20');
    const inside = el.querySelector<HTMLButtonElement>('[data-date="2024-03-05"]')!;
    expect(inside.textContent).toMatch(/4/);
    expect(inside.className).toContain('--pt-brand');
    expect(inside.className).not.toContain('opacity-20');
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
