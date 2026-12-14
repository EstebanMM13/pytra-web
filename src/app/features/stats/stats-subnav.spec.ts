import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Location } from '@angular/common';
import { provideTranslateService } from '@ngx-translate/core';
import { StatsSubnav, StatsSubnavItem } from './stats-subnav';

@Component({
  imports: [StatsSubnav],
  template: `<app-stats-subnav [items]="items" [active]="active" label="nav" /><div id="b"></div>`,
})
class HostStub {
  items: StatsSubnavItem[] = [];
  active = 'a';
}

describe('Stats subnav', () => {
  function setup(items: StatsSubnavItem[]) {
    TestBed.configureTestingModule({ imports: [HostStub], providers: [provideRouter([]), provideTranslateService()] });
    const fixture = TestBed.createComponent(HostStub);
    fixture.componentInstance.items = items;
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('links each section, marking the active one, and picks one from a dropdown on phones', () => {
    const { fixture, el } = setup([
      { key: 'a', label: 'A', link: '/stats/games', queryParams: { year: 2025 } },
      { key: 'b', label: 'B', link: '/stats/games', queryParams: { by: 'b', year: 2025 } },
    ]);
    const links = [...el.querySelectorAll('[data-subnav] a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/stats/games?year=2025', '/stats/games?by=b&year=2025']);
    expect(links.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null]);

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('[data-subnav-select] button')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLElement>('[data-subnav-select] [role="option"]')[1].click();
    expect(navigate).toHaveBeenCalledWith(['/stats/games'], { queryParams: { by: 'b', year: 2025 }, replaceUrl: true });
  });

  it('scrolls smoothly to a section of the same page, putting its anchor in the URL', () => {
    const { el } = setup([
      { key: 'a', label: 'A', fragment: 'a' },
      { key: 'b', label: 'B', fragment: 'b' },
    ]);
    const target = el.querySelector<HTMLElement>('#b')!;
    target.scrollIntoView = vi.fn();
    const replaceState = vi.spyOn(TestBed.inject(Location), 'replaceState');
    const link = el.querySelector<HTMLAnchorElement>('[data-subnav-item="b"]')!;
    expect(link.getAttribute('href')).toBe('/#b');
    link.click();
    expect(target.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(replaceState).toHaveBeenCalledWith('/#b');
    expect(el.querySelector('[data-subnav-item="a"]')!.getAttribute('aria-current')).toBe('location');
  });
});
