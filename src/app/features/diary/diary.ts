import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DiaryDay } from '../../core/models/diary.model';
import { DiaryService } from '../../core/services/diary.service';
import { Navbar } from '../../shared/navbar/navbar';
import { ICONS } from '../../shared/ui/icons';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { compactHours, formatHours } from '../../shared/pipes/hours.pipe';
import { ratingLocale } from '../../shared/utils/rating-format';
import { todayIso } from '../../shared/utils/run-dates';
import { DiaryDayEditor } from './diary-day-editor';
import { DiaryMonthPicker } from './diary-month-picker';
import {
  CalendarCell,
  DIARY_LEVEL_CLASS,
  DiaryLevel,
  buildMonthGrid,
  dayLabel,
  diaryGameParam,
  diaryMonthParam,
  gridRange,
  isValidDiaryDate,
  levelRanges,
  monthLabel,
  monthOf,
  monthTotal,
  shiftMonth,
  weekdayLabels,
} from './diary.logic';

/**
 * The play diary: a month calendar coloured by the hours played each day. Tapping a day opens its
 * editor; `/diary?date=yyyy-mm-dd` opens that day directly (dashboard card, daily reminder), and
 * `&game=<id>` adds that game's line to it (the dashboard's "log session").
 */
@Component({
  selector: 'app-diary',
  imports: [Navbar, TranslatePipe, LucideDynamicIcon, SectionHeader, Skeleton, DiaryDayEditor, DiaryMonthPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './diary.html',
})
export class Diary {
  protected readonly icons = ICONS;

  private readonly diaryService = inject(DiaryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  protected readonly today = signal(todayIso());
  private readonly current = monthOf(this.today())!;
  protected readonly year = signal(this.current.year);
  protected readonly month = signal(this.current.month);
  /** Days of the shown grid; null while loading. */
  protected readonly days = signal<DiaryDay[] | null>(null);
  protected readonly loadError = signal(false);
  /** Day open in the editor. */
  protected readonly editing = signal<string | null>(null);
  /** `?game=` with the day: the editor opens with that game's line ready for its hours. */
  protected readonly presetGame = signal<number | null>(null);

  private readonly locale = computed(() => ratingLocale(this.translate.currentLang() ?? 'es'));
  protected readonly weekdays = computed(() => weekdayLabels(this.locale()));
  protected readonly title = computed(() => monthLabel(this.year(), this.month(), this.locale()));
  protected readonly weeks = computed(() =>
    buildMonthGrid(this.year(), this.month(), this.days() ?? [], this.today()),
  );
  protected readonly total = computed(() =>
    formatHours(monthTotal(this.days() ?? [], this.year(), this.month()), this.locale()),
  );
  /** Legend entries: each level's colour with its hour range ("< 2 h", "2–3,5 h", "5 h o más"). */
  protected readonly legend = computed(() => {
    const number = new Intl.NumberFormat(this.locale(), { maximumFractionDigits: 1 });
    return levelRanges().map(({ level, min, max }) => {
      let key = 'range';
      if (level === 0) key = 'none';
      else if (min === null) key = 'under';
      else if (max === null) key = 'over';
      const params = { min: min === null ? '' : number.format(min), max: max === null ? '' : number.format(max) };
      return { level, label: this.translate.instant(`diary.calendar.legend.${key}`, params) as string };
    });
  });
  protected readonly isCurrentMonth = computed(
    () => this.year() === this.current.year && this.month() === this.current.month,
  );
  /** The shown month's days with an entry, latest first. */
  protected readonly monthDays = computed(() => {
    const prefix = `${this.year()}-${String(this.month()).padStart(2, '0')}-`;
    return (this.days() ?? []).filter((d) => d.date.startsWith(prefix)).reverse();
  });

  private requestId = 0;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const date = params.get('date');
      if (isValidDiaryDate(date)) {
        const month = monthOf(date)!;
        if (month.year !== this.year() || month.month !== this.month() || this.days() === null) {
          this.showMonth(month.year, month.month);
        }
        this.presetGame.set(diaryGameParam(params.get('game')));
        this.editing.set(date);
      } else {
        this.presetGame.set(null);
        this.editing.set(null);
        // ?month=YYYY-MM opens that month (the stats month bars link here).
        const month = diaryMonthParam(params.get('month'));
        if (month && (month.year !== this.year() || month.month !== this.month() || this.days() === null)) {
          this.showMonth(month.year, month.month);
        } else if (this.days() === null) {
          this.load();
        }
      }
    });
  }

  protected shift(delta: number): void {
    const next = shiftMonth(this.year(), this.month(), delta);
    this.showMonth(next.year, next.month);
  }

  protected goToToday(): void {
    this.showMonth(this.current.year, this.current.month);
  }

  protected open(date: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { date } });
  }

  protected openToday(): void {
    this.open(this.today());
  }

  protected closeEditor(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  /** After a save, refresh the month of the saved day (the editor's date may have been changed). */
  protected onSaved(date: string): void {
    this.closeEditor();
    const month = monthOf(date);
    if (month && (month.year !== this.year() || month.month !== this.month())) {
      this.showMonth(month.year, month.month);
    } else {
      this.load(true);
    }
  }

  protected retry(): void {
    this.load();
  }

  protected cellClass(cell: CalendarCell): string {
    const today = cell.isToday ? ' ring-2 ring-inset ring-brand-light font-bold' : '';
    // Days of other months fade out: no hour colour, only a faint day number.
    if (!cell.inMonth) return `${DIARY_LEVEL_CLASS[0]} opacity-20${today}`;
    return `${DIARY_LEVEL_CLASS[cell.level]}${today}`;
  }

  protected legendClass(level: DiaryLevel): string {
    return DIARY_LEVEL_CLASS[level];
  }

  protected cellLabel(cell: CalendarCell): string {
    const day = dayLabel(cell.date, this.locale(), this.year());
    return cell.hasEntry
      ? this.translate.instant('diary.calendar.dayWithHours', {
          day,
          hours: formatHours(cell.hours, this.locale()),
        })
      : day;
  }

  protected hours(value: number): string {
    return formatHours(value, this.locale());
  }

  protected shortHours(value: number): string {
    return compactHours(value);
  }

  protected dayTitle(date: string): string {
    return dayLabel(date, this.locale(), this.current.year);
  }

  protected gameNames(day: DiaryDay): string {
    return day.games
      .map((g) => g.gameName ?? '')
      .filter(Boolean)
      .join(' · ');
  }

  protected showMonth(year: number, month: number): void {
    this.year.set(year);
    this.month.set(month);
    this.load();
  }

  /** `keepShown`: refresh the same month without blanking it (after a save). */
  private load(keepShown = false): void {
    const id = ++this.requestId;
    const { from, to } = gridRange(this.year(), this.month());
    if (!keepShown) this.days.set(null);
    this.loadError.set(false);
    this.diaryService.findRange(from, to).subscribe({
      next: (days) => {
        if (id === this.requestId) this.days.set(days);
      },
      error: () => {
        if (id !== this.requestId) return;
        this.days.set([]);
        this.loadError.set(true);
      },
    });
  }
}
