import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenu, menuPosition } from './action-menu';

describe('menuPosition', () => {
  const viewport = { width: 400, height: 800 };

  it('opens under the button, aligned to its right edge', () => {
    expect(menuPosition({ top: 100, bottom: 140, right: 380 }, { width: 200, height: 120 }, viewport)).toEqual({ left: 180, top: 146 });
  });

  it('opens above when it does not fit below, and never leaves the screen', () => {
    expect(menuPosition({ top: 740, bottom: 780, right: 90 }, { width: 200, height: 120 }, viewport)).toEqual({ left: 8, top: 614 });
  });
});

describe('ActionMenu', () => {
  let fixture: ComponentFixture<ActionMenu>;
  const picked = vi.fn();

  beforeEach(() => {
    picked.mockClear();
    fixture = TestBed.createComponent(ActionMenu);
    fixture.componentRef.setInput('ariaLabel', 'More options');
    fixture.componentRef.setInput('items', [
      { value: 'add', label: 'Add' },
      { value: 'off', label: 'Off', disabled: true },
      { value: 'ignore', label: 'Ignore', hint: 'For good' },
    ]);
    fixture.componentInstance.picked.subscribe(picked);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  const trigger = () => (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
  const menu = () => document.body.querySelector<HTMLElement>('[role="menu"]');
  const items = () => [...menu()!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  const press = (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };
  const open = () => {
    trigger().click();
    fixture.detectChanges();
  };

  it('opens on the body, out of any scrolling list, with the first action focused', () => {
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    open();

    expect(menu()!.parentElement).toBe(document.body);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(items()[0]);
  });

  it('runs an action, closes and gives the focus back to its button', () => {
    open();
    items()[2].click();
    fixture.detectChanges();

    expect(picked).toHaveBeenCalledWith('ignore');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('moves with the arrows, skipping disabled actions, and closes with Escape', () => {
    open();
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[2]);
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[0]);
    press('End');
    expect(document.activeElement).toBe(items()[2]);

    press('Escape');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(picked).not.toHaveBeenCalled();
  });

  it('closes when pressing outside or scrolling', () => {
    open();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(menu()).toBeNull();

    open();
    document.body.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(menu()).toBeNull();
  });

  it('leaves nothing behind when it goes away while open', () => {
    open();
    fixture.destroy();
    expect(menu()).toBeNull();
  });
});
