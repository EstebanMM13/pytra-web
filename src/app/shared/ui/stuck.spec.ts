import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Stuck } from './stuck';

@Component({
  imports: [Stuck],
  template: `<div appStuck style="position: sticky; top: 62px"></div>`,
})
class Host {}

describe('Stuck', () => {
  function setup(rectTop: number) {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('[appStuck]') as HTMLElement;
    el.getBoundingClientRect = () => ({ top: rectTop }) as DOMRect;
    return el;
  }

  function scrollTo(y: number): void {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true });
    window.dispatchEvent(new Event('scroll'));
  }

  afterEach(() => scrollTo(0));

  it('marks the element while it sits at its sticky top after scrolling', () => {
    const el = setup(62);
    scrollTo(400);
    expect(el.hasAttribute('data-stuck')).toBe(true);
  });

  it('does not mark it while it is still below its sticky top (in the page flow)', () => {
    const el = setup(240);
    scrollTo(40);
    expect(el.hasAttribute('data-stuck')).toBe(false);
  });

  it('clears the mark back at the top of the page', () => {
    const el = setup(62);
    scrollTo(400);
    scrollTo(0);
    expect(el.hasAttribute('data-stuck')).toBe(false);
  });
});
