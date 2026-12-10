import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { figureParts, StatsFigure } from './stats-figure';
import { StatsKpi, StatsKpiStrip } from './stats-kpi';
import { StatsListRow } from './stats-list-row';

describe('figureParts', () => {
  it('splits numbers from their units', () => {
    expect(figureParts('12 h 30 min')).toEqual([
      { text: '12', unit: false },
      { text: 'h', unit: true },
      { text: '30', unit: false },
      { text: 'min', unit: true },
    ]);
    expect(figureParts('3.749 h')).toEqual([
      { text: '3.749', unit: false },
      { text: 'h', unit: true },
    ]);
    expect(figureParts('70 %')).toEqual([
      { text: '70', unit: false },
      { text: '%', unit: true },
    ]);
    expect(figureParts('8,4')).toEqual([{ text: '8,4', unit: false }]);
  });

  it('keeps a text without digits whole', () => {
    expect(figureParts('—')).toEqual([{ text: '—', unit: false }]);
  });
});

@Component({
  imports: [StatsFigure, StatsKpi, StatsKpiStrip, StatsListRow],
  template: `
    <app-stats-figure text="18 días" size="xl" tone="brand" />
    <app-stats-kpi-strip>
      <app-stats-kpi
        label="Tasa"
        key="rate"
        value="70 %"
        [meter]="0.7"
        meterLabel="70 %"
        hint="7 terminadas"
        link="/stats/style"
      />
      <app-stats-kpi label="Racha" key="streak" [value]="null" />
      <app-stats-kpi label="Nota" key="loading" loading />
    </app-stats-kpi-strip>
    <app-stats-list-row
      label="Saga"
      value="A very long saga name that never gets cut"
      detail="7 de 12 jugados"
      figure="120 h"
      [bar]="bar()"
      barLabel="34 %"
      link="/stats/sagas"
      key="saga"
    />
  `,
})
class Host {
  readonly bar = signal<number | null>(0.34);
}

describe('stats base components', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('draws figures in mono with a smaller unit', () => {
    const { el } = setup();
    const figure = el.querySelector('app-stats-figure')!;
    expect(figure.className).toContain('font-mono');
    const [number, unit] = Array.from(figure.querySelectorAll('span'));
    expect(number.textContent).toBe('18');
    expect(number.className).toContain('text-brand-light');
    expect(unit.textContent).toBe('días');
    expect(unit.className).toContain('text-text-3');
  });

  it('links an indicator to its page, with its meter and hint', () => {
    const { el } = setup();
    const rate = el.querySelector('[data-kpi-key="rate"]')!;
    expect(rate.tagName).toBe('A');
    expect(rate.getAttribute('href')).toBe('/stats/style');
    expect(rate.querySelector('[data-kpi-meter]')!.getAttribute('role')).toBe('img');
    expect(rate.querySelector('[data-kpi-meter]')!.getAttribute('aria-label')).toBe('70 %');
    expect(rate.querySelector('[data-kpi-hint]')!.textContent).toContain('7 terminadas');
  });

  it('shows a dash without a value and keeps the room while loading', () => {
    const { el } = setup();
    expect(el.querySelector('[data-kpi-key="streak"]')!.tagName).toBe('DIV');
    expect(el.querySelector('[data-kpi-key="streak"] [data-kpi-value]')!.textContent!.trim()).toBe(
      '—',
    );
    expect(el.querySelector('[data-kpi-key="loading"] [data-kpi-value]')).toBeNull();
  });

  it('renders a list row whole, with its labelled bar and figure', () => {
    const { fixture, el } = setup();
    const row = el.querySelector('[data-row-key="saga"]')!;
    expect(row.getAttribute('href')).toBe('/stats/sagas');
    expect(row.querySelector('[data-row-value]')!.textContent).toBe(
      'A very long saga name that never gets cut',
    );
    expect(row.querySelector('[data-row-value]')!.className).not.toContain('truncate');
    expect(row.querySelector('[data-row-bar-label]')!.textContent).toBe('34 %');
    expect(row.querySelector('[data-row-figure]')!.textContent).toContain('120');
    fixture.componentInstance.bar.set(null);
    fixture.detectChanges();
    expect(el.querySelector('[data-row-bar-label]')).toBeNull();
  });
});
