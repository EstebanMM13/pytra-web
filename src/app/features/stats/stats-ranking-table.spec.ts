import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { RankingColumnKey, RankingRow, StatsRankingTable, rankingColumns } from './stats-ranking-table';

const row = (i: number): RankingRow => ({
  key: i,
  name: `Game ${i}`,
  detail: i === 1 ? 'FromSoftware · PS5' : null,
  share: 1 / i,
  cells: { hours: `${100 - i} h`, rating: i === 1 ? '9,5' : null, runs: String(i), last: '2024' },
  link: ['/games', i],
  queryParams: i === 2 ? { sort: 'hours' } : null,
});

@Component({
  imports: [StatsRankingTable],
  template: `<app-stats-ranking-table [rows]="rows()" [columns]="columns" [sort]="sort()" [limit]="limit()" unit="games" caption="Ranking" />`,
})
class Host {
  readonly rows = signal<RankingRow[]>([row(1), row(2)]);
  readonly columns = rankingColumns(['hours', 'rating', 'runs', 'last']);
  readonly sort = signal<RankingColumnKey>('hours');
  readonly limit = signal<number | null>(null);
}

describe('StatsRankingTable', () => {
  function setup(change: (host: Host) => void = () => {}) {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideRouter([]), provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    change(fixture.componentInstance);
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('is a semantic table: rank, name with its second line, and the figure columns', () => {
    const { el } = setup();
    const table = el.querySelector('table[data-ranking-table]')!;
    expect(table.querySelector('caption')!.textContent).toContain('Ranking');
    expect([...table.querySelectorAll('thead th')].map((th) => th.getAttribute('scope'))).toEqual(Array(6).fill('col'));
    expect([...table.querySelectorAll('thead th[data-col]')].map((th) => th.getAttribute('data-col'))).toEqual(['hours', 'rating', 'runs', 'last']);
    const rows = table.querySelectorAll('tbody tr[data-ranking-row]');
    expect(rows).toHaveLength(2);
    expect([...rows].map((r) => r.querySelector('[data-rank]')!.textContent!.trim())).toEqual(['1', '2']);
    expect(rows[0].querySelector('[data-row-name]')!.textContent).toContain('Game 1');
    expect(rows[0].querySelector('[data-row-detail]')!.textContent).toContain('FromSoftware · PS5');
    expect(rows[1].querySelector('[data-row-detail]')).toBeNull();
    expect([...table.querySelectorAll('a[data-row-link]')].map((a) => a.getAttribute('href'))).toEqual(['/games/1', '/games/2?sort=hours']);
  });

  it('marks the sort column header with ↓ and gives it the bar', () => {
    const { fixture, host, el } = setup();
    const sortHeader = () => el.querySelector('thead th[data-sort-col]')!;
    expect(sortHeader().getAttribute('data-col')).toBe('hours');
    expect(sortHeader().getAttribute('aria-sort')).toBe('descending');
    expect(sortHeader().textContent).toContain('↓');
    expect(el.querySelectorAll('tbody [data-cell="hours"] .bar-fill')).toHaveLength(2);
    expect(el.querySelector('tbody [data-cell="rating"] .bar-fill')).toBeNull();

    host.sort.set('rating');
    fixture.detectChanges();
    expect(sortHeader().getAttribute('data-col')).toBe('rating');
    expect(el.querySelectorAll('thead th[aria-sort]')).toHaveLength(1);
    expect(el.querySelector<HTMLElement>('tbody [data-cell="rating"] .bar-fill')!.style.backgroundColor).toContain('--pt-gold');
  });

  it('shows ratings in gold and a dash for a missing figure', () => {
    const { el } = setup();
    const ratings = el.querySelectorAll('tbody [data-cell="rating"]');
    expect(ratings[0].querySelector('.text-gold')!.textContent).toContain('9,5');
    expect(ratings[1].textContent).toContain('—');
  });

  it('lists the same rows on phones with the sort figure', () => {
    const { el } = setup();
    const rows = el.querySelectorAll('[data-ranking-list] [data-list-row]');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-row-figure]')!.textContent).toContain('99');
    expect(rows[0].getAttribute('href')).toBe('/games/1');
  });

  it('cuts a long list with an "N of M" footer and a "See all" toggle', () => {
    const { fixture, el } = setup((host) => {
      host.rows.set(Array.from({ length: 12 }, (_, i) => row(i + 1)));
      host.limit.set(10);
    });
    expect(el.querySelectorAll('tbody tr')).toHaveLength(10);
    expect(el.querySelector('[data-ranking-count]')!.textContent).toContain('stats.rankings.count');
    const toggle = el.querySelector<HTMLButtonElement>('[data-ranking-toggle]')!;
    expect(toggle.textContent).toContain('stats.rankings.showAll');
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(12);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toContain('stats.rankings.showLess');
  });

  it('shows a list only one row over the limit whole, without a footer', () => {
    const { el } = setup((host) => {
      host.rows.set(Array.from({ length: 11 }, (_, i) => row(i + 1)));
      host.limit.set(10);
    });
    expect(el.querySelectorAll('tbody tr')).toHaveLength(11);
    expect(el.querySelector('[data-ranking-footer]')).toBeNull();
  });
});
