import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Streak } from '../../core/models/stats.model';
import { StatsService } from '../../core/services/stats.service';
import { HoursPipe } from '../../shared/pipes/hours.pipe';
import { TranslatePluralPipe } from '../../shared/pipes/translate-plural.pipe';
import { ICONS } from '../../shared/ui/icons';
import { MiniBar, MiniBarChart } from '../../shared/ui/mini-bar-chart';
import { SectionHeader } from '../../shared/ui/section-header';
import { Skeleton } from '../../shared/ui/skeleton';
import { StatCard } from '../../shared/ui/stat-card';
import { StatStrip } from '../../shared/ui/stat-strip';
import { todayIso } from '../../shared/utils/run-dates';
import { DIARY_LEVEL_CLASS, DiaryLevel } from '../diary/diary.logic';
import { monthLabels, monthValueLabel } from './stats-year.logic';
import { statsFormat } from './stats-format';
import { StatsHero } from './stats-hero';
import { StatsLoadError } from './stats-load-error';
import { statsSection } from './stats-section';
import {
  HeatCell,
  activityWindow,
  buildWindowHeatmap,
  percentFormat,
  recordDay,
  yearLongestStreak,
  isoToUtcDate,
  weekdayDate,
  weekdayShortLabels,
  windowActiveShare,
  windowHalves,
  windowHoursTrend,
} from './stats.logic';

/**
 * Activity block of a year's page: the year's diary days as a GitHub-style heatmap
 * (two half-year strips on phones so the cells stay tappable, one strip from md), streaks and
 * hours per weekday. A tap picks a day and reads its date and hours out (phones have no hover
 * title) with a "Ver en el diario" link; tapping the picked day again opens it too.
 */
@Component({
  selector: 'app-stats-activity',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    TranslatePluralPipe,
    HoursPipe,
    LucideDynamicIcon,
    MiniBarChart,
    SectionHeader,
    Skeleton,
    StatCard,
    StatStrip,
    StatsHero,
    StatsLoadError,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats-activity.html',
  host: { class: 'flex flex-col gap-4 md:gap-6' },
})
export class StatsActivity {
  protected readonly icons = ICONS;
  protected readonly levels: DiaryLevel[] = [0, 1, 2, 3, 4];
  protected readonly levelClass = DIARY_LEVEL_CLASS;
  private readonly stats = inject(StatsService);
  private readonly format = statsFormat();

  /** The year on screen; null for the last 12 months (all time has no single calendar to draw). */
  readonly year = input<number | null>(null);
  protected readonly section = statsSection(
    (year) => (year === null ? this.stats.getRecentActivity() : this.stats.getActivity(year)),
    this.year,
  );
  /** Whether the last 12 months are on screen (texts say "12 months" instead of "the year"). */
  protected readonly recent = computed(() => this.year() === null);
  protected readonly state = this.section.state;
  /** Today (YYYY-MM-DD), read once: the current year and the trend's last month. */
  private readonly today = todayIso();
  private readonly currentYear = Number(this.today.slice(0, 4));

  /** The year of the data (the current one for the last 12 months): streak dates outside it show their year. */
  private readonly viewYear = computed(() => this.state().data?.year ?? this.year() ?? this.currentYear);
  /** The days on screen: the answer's calendar year or last 12 months. */
  private readonly window = computed(() => {
    const data = this.state().data;
    return data ? activityWindow(data) : null;
  });
  protected readonly months = computed(() => monthLabels(this.format.lang(), 'short'));
  /** Monday, Wednesday and Friday rows are labelled (GitHub style); the others stay blank. */
  protected readonly rowLabels = computed(() =>
    weekdayShortLabels(this.format.locale()).map((label, i) => (i % 2 === 0 && i < 6 ? label : '')),
  );

  protected readonly heatmap = computed(() => {
    const data = this.state().data;
    const window = this.window();
    return data && window ? buildWindowHeatmap(window, data.days) : null;
  });
  /**
   * Hours per month of the viewed days (see `windowHoursTrend`): the hours tile's sparkline. It adds up
   * the same diary days as the tile's figure (the API's `totalHours` is their sum), and only its
   * shape is drawn, so a rounding difference would not show.
   */
  protected readonly hoursTrend = computed(() => {
    const data = this.state().data;
    const window = this.window();
    return data && window ? windowHoursTrend(data.days, window, this.today) : null;
  });
  /** Share of the viewed days played (elapsed days only): the active days meter. */
  protected readonly activeShare = computed(() => {
    const data = this.state().data;
    const window = this.window();
    return data && window ? windowActiveShare(data.activeDays, window, this.today) : null;
  });
  protected readonly activeShareHint = computed(() => {
    const share = this.activeShare();
    const key = this.recent() ? 'stats.activity.recent.activeShare' : 'stats.activity.activeShare';
    return share === null ? null : this.format.text(key, { share: percentFormat(this.format.locale())(share) });
  });
  /** Only days reaching today have a live streak; a past year shows its best streak alone. */
  protected readonly isCurrentYear = computed(() => {
    const window = this.window();
    return window ? window.from <= this.today && this.today <= window.to : this.year() === null || this.year() === this.currentYear;
  });
  /** The year's own best streak: the API's streaks are all-time, the same for every year. */
  protected readonly yearStreak = computed(() => yearLongestStreak(this.state().data?.days ?? []));
  protected readonly bestStreakLabel = computed(() =>
    this.recent() ? 'stats.activity.recent.streak' : 'stats.activity.yearStreak',
  );
  protected readonly record = computed(() => recordDay(this.state().data?.days ?? []));
  /** "4,5 h por día jugado" under the hours tile. */
  protected readonly perDayHint = computed(() => {
    const data = this.state().data;
    if (!data?.activeDays) return null;
    return this.format.text('stats.activity.perDay', { hours: this.format.hours(data.totalHours / data.activeDays) });
  });
  /** "Tu día fuerte: sábado" over the weekday chart (the weekday with the most hours), null without hours. */
  protected readonly weekdayCaption = computed(() => {
    const weekdays = this.state().data?.weekdays ?? [];
    const top = weekdays.reduce<(typeof weekdays)[number] | null>((best, d) => (d.hours > (best?.hours ?? 0) ? d : best), null);
    if (!top) return null;
    const day = new Intl.DateTimeFormat(this.format.locale(), { weekday: 'long', timeZone: 'UTC' }).format(weekdayDate(top.dayOfWeek));
    return this.format.text('stats.activity.topWeekday', { day, hours: this.format.hours(top.hours) });
  });

  /** "3 mar" (a record day is always inside the viewed year). */
  protected dayLabel(iso: string): string {
    return new Intl.DateTimeFormat(this.format.locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
      isoToUtcDate(iso),
    );
  }

  protected readonly halves = computed(() => {
    const data = this.state().data;
    const window = this.window();
    return data && window ? windowHalves(window).map((half) => buildWindowHeatmap(half, data.days)) : [];
  });


  protected readonly weekdayBars = computed<MiniBar[]>(() => {
    const data = this.state().data;
    if (!data) return [];
    const f = this.format;
    const narrow = new Intl.DateTimeFormat(f.locale(), { weekday: 'narrow', timeZone: 'UTC' });
    const long = new Intl.DateTimeFormat(f.locale(), { weekday: 'long', timeZone: 'UTC' });
    return data.weekdays.map((day) => {
      const date = weekdayDate(day.dayOfWeek);
      return {
        key: day.dayOfWeek,
        value: day.hours,
        label: narrow.format(date),
        subLabel: monthValueLabel(day.hours) || null,
        title: f.text('stats.activity.weekdayTitle', {
          day: long.format(date),
          hours: f.hours(day.hours),
          days: f.plural('stats.days', day.daysPlayed),
        }),
      };
    });
  });

  /** Hover / tap text of every day, built once per data or language change (not per cell render). */
  private readonly cellTitles = computed(() => {
    const map = this.heatmap();
    const titles = new Map<string, string>();
    if (!map) return titles;
    const f = this.format;
    const day = new Intl.DateTimeFormat(f.locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    for (const cell of map.cells) {
      if (!cell) continue;
      titles.set(
        cell.date,
        f.text('stats.activity.dayTitle', { day: day.format(isoToUtcDate(cell.date)), hours: f.hours(cell.hours) }),
      );
    }
    return titles;
  });

  protected cellTitle(cell: HeatCell): string {
    return this.cellTitles().get(cell.date) ?? cell.date;
  }

  /** Day picked on the heatmap: its readout and diary link show under the map. */
  protected readonly picked = signal<HeatCell | null>(null);

  protected cellClass(cell: HeatCell): string {
    return DIARY_LEVEL_CLASS[cell.level] + (this.picked()?.date === cell.date ? ' ring-1 ring-text' : '');
  }

  private readonly router = inject(Router);

  /** First tap picks the day (readout + link); a tap on the picked day opens it in the diary. */
  protected tap(cell: HeatCell): void {
    if (this.picked()?.date === cell.date) {
      void this.router.navigate(['/diary'], { queryParams: { date: cell.date } });
    } else {
      this.picked.set(cell);
    }
  }

  /** "12 oct – 20 oct" (with the year when the streak is outside the viewed year). */
  protected streakRange(streak: Streak): string | null {
    if (!streak.startDate || !streak.endDate || streak.length === 0) return null;
    const year = this.viewYear();
    const short = (iso: string): string => {
      const date = isoToUtcDate(iso);
      const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', timeZone: 'UTC' };
      if (date.getUTCFullYear() !== year) options.year = 'numeric';
      return new Intl.DateTimeFormat(this.format.locale(), options).format(date);
    };
    return this.format.text('stats.activity.streakRange', { from: short(streak.startDate), to: short(streak.endDate) });
  }

  protected columnsStyle(columns: number): string {
    return `repeat(${columns}, minmax(0, 1fr))`;
  }
}
