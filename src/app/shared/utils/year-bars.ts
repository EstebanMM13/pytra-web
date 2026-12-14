import { YearStat } from '../../core/models/stats.model';
import { formatHours } from '../pipes/hours.pipe';
import { MiniBar } from '../ui/mini-bar-chart';

/** Hours per year as chart bars, oldest first, each opening the stats summary of its year. */
export function yearHourBars(years: readonly YearStat[], locale: string): MiniBar[] {
  return [...years]
    .sort((a, b) => a.year - b.year)
    .map((y) => {
      const hours = formatHours(y.totalHours, locale);
      return {
        key: y.year,
        value: y.totalHours,
        label: `'${String(y.year).slice(-2)}`,
        fullLabel: String(y.year),
        // Whole hours keep the per-year label on one line under narrow bars.
        subLabel: `${Math.round(y.totalHours)} h`,
        title: `${y.year}: ${hours}`,
        hint: hours,
        link: '/stats',
        queryParams: { year: y.year },
      };
    });
}
