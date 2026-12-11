import { YearStat } from '../../core/models/stats.model';
import { formatHours } from '../pipes/hours.pipe';
import { MiniBar } from '../ui/mini-bar-chart';

/** Hours per year as chart bars, oldest first, each linking to its year. */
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
        // On the column's cap; whole hours keep it on one line over a thin column.
        topLabel: `${Math.round(y.totalHours)} h`,
        title: `${y.year}: ${hours}`,
        hint: hours,
        link: `/years/${y.year}`,
      };
    });
}
