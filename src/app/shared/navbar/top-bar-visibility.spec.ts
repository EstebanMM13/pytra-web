import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SHOW_AFTER_UP_PX, TOP_ZONE_PX, TopBarVisibility } from './top-bar-visibility';

@Component({ template: '' })
class Blank {}

describe('TopBarVisibility', () => {
  function setup() {
    scrollTo(0);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Blank }])] });
    return TestBed.inject(TopBarVisibility);
  }

  function scrollTo(y: number): void {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true });
    window.dispatchEvent(new Event('scroll'));
  }

  const hiddenAttr = () => document.documentElement.hasAttribute('data-top-bar-hidden');

  afterEach(() => {
    TestBed.resetTestingModule();
    document.documentElement.removeAttribute('data-top-bar-hidden');
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
  });

  it('hides the bar when scrolling down past the top, and marks <html> for the CSS', () => {
    const bar = setup();
    scrollTo(300);
    expect(bar.hidden()).toBe(true);
    expect(hiddenAttr()).toBe(true);
  });

  it('keeps the bar while still near the top of the page', () => {
    const bar = setup();
    scrollTo(TOP_ZONE_PX - 10);
    expect(bar.hidden()).toBe(false);
  });

  it('does not bring the bar back on a small scroll up, only after a deliberate one', () => {
    const bar = setup();
    scrollTo(1000);
    scrollTo(1000 - (SHOW_AFTER_UP_PX - 20));
    expect(bar.hidden()).toBe(true);
    // The upward travel adds up across scroll events.
    scrollTo(1000 - SHOW_AFTER_UP_PX);
    expect(bar.hidden()).toBe(false);
    expect(hiddenAttr()).toBe(false);
  });

  it('starts counting the upward travel again after any scroll down', () => {
    const bar = setup();
    scrollTo(1000);
    scrollTo(1000 - (SHOW_AFTER_UP_PX - 10));
    scrollTo(1000);
    scrollTo(1000 - (SHOW_AFTER_UP_PX - 10));
    expect(bar.hidden()).toBe(true);
  });

  it('shows the bar back at the top of the page', () => {
    const bar = setup();
    scrollTo(1000);
    scrollTo(0);
    expect(bar.hidden()).toBe(false);
  });

  it('keeps the bar while something pins it (an open menu), and can hide again once unpinned', () => {
    const bar = setup();
    const menu = {};
    bar.pin(menu);
    scrollTo(1000);
    expect(bar.hidden()).toBe(false);
    bar.unpin(menu);
    scrollTo(1300);
    expect(bar.hidden()).toBe(true);
  });

  it('pinning a hidden bar brings it back', () => {
    const bar = setup();
    scrollTo(1000);
    bar.pin({});
    expect(bar.hidden()).toBe(false);
  });

  it('shows the bar on every new screen', async () => {
    const bar = setup();
    scrollTo(1000);
    await TestBed.inject(Router).navigateByUrl('/games');
    expect(bar.hidden()).toBe(false);
  });
});
