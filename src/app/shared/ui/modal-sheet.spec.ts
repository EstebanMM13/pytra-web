import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ModalSheet } from './modal-sheet';

@Component({
  imports: [ModalSheet],
  template: `
    <div class="card-glass" data-card>
      @if (first()) {
        <app-modal-sheet title="First" viewOnly (closed)="closed.push('first'); first.set(false)">
          <button type="button">a</button>
        </app-modal-sheet>
      }
      @if (second()) {
        <app-modal-sheet title="Second" viewOnly (closed)="closed.push('second'); second.set(false)">
          <button type="button">b</button>
        </app-modal-sheet>
      }
    </div>
  `,
})
class Host {
  readonly first = signal(false);
  readonly second = signal(false);
  readonly closed: string[] = [];
}

@Component({
  imports: [ModalSheet],
  template: `
    <app-modal-sheet title="Plain" saveLabel="Save">
      @if (custom()) {
        <ng-template #sheetTitle><button type="button" data-custom-title>Custom</button></ng-template>
        <ng-template #sheetFooter><span data-footer-start>Total: 6 h</span></ng-template>
      }
      <p>body</p>
    </app-modal-sheet>
  `,
})
class SlotHost {
  readonly custom = signal(false);
}

@Component({
  imports: [ModalSheet],
  template: `<app-modal-sheet title="Low" viewOnly [compact]="compact()" (closed)="closed()"><button type="button">a</button></app-modal-sheet>`,
})
class CompactHost {
  readonly compact = signal(true);
  readonly closed = vi.fn();
}

describe('ModalSheet compact', () => {
  it('closes on a tap outside the panel, not inside it; a full sheet never does', () => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(CompactHost);
    fixture.detectChanges();
    const backdrop = document.body.querySelector<HTMLElement>('[data-sheet-backdrop]')!;
    backdrop.querySelector<HTMLElement>('[role=dialog]')!.click();
    expect(fixture.componentInstance.closed).not.toHaveBeenCalled();
    backdrop.click();
    expect(fixture.componentInstance.closed).toHaveBeenCalledTimes(1);
    fixture.componentInstance.compact.set(false);
    fixture.detectChanges();
    backdrop.click();
    expect(fixture.componentInstance.closed).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});

describe('ModalSheet', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const open = (which: 'first' | 'second') => {
      host[which].set(true);
      fixture.detectChanges();
    };
    const close = (which: 'first' | 'second') => {
      host[which].set(false);
      fixture.detectChanges();
    };
    const sheets = () => [...document.body.querySelectorAll('app-modal-sheet')];
    return { fixture, host, open, close, sheets };
  }

  beforeEach(() => {
    document.body.style.overflow = 'auto';
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('moves to <body> when opened, outside its card, and leaves on destroy', () => {
    const { fixture, open, sheets } = setup();
    open('first');
    expect(sheets()).toHaveLength(1);
    expect(sheets()[0].parentElement).toBe(document.body);
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-card] app-modal-sheet')).toBeNull();

    // Destroying the whole page while the sheet is open removes it too.
    fixture.destroy();
    expect(sheets()).toHaveLength(0);
    expect(document.body.style.overflow).toBe('auto');
  });

  for (const order of [
    ['first', 'second'],
    ['second', 'first'],
  ] as const) {
    it(`locks page scroll until the last sheet closes (closing ${order.join(' then ')})`, () => {
      const { open, close } = setup();
      open('first');
      open('second');
      expect(document.body.style.overflow).toBe('hidden');
      close(order[0]);
      expect(document.body.style.overflow).toBe('hidden');
      close(order[1]);
      expect(document.body.style.overflow).toBe('auto');
    });
  }

  it('closes only the topmost sheet on Escape', () => {
    const { fixture, host, open, sheets } = setup();
    open('first');
    open('second');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(host.closed).toEqual(['second']);
    expect(sheets().map((s) => s.querySelector('[role="dialog"]')?.getAttribute('aria-label'))).toEqual(['First']);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(host.closed).toEqual(['second', 'first']);
    expect(sheets()).toHaveLength(0);
  });

  describe('title and footer slots', () => {
    function slotSetup(custom: boolean) {
      TestBed.configureTestingModule({ imports: [SlotHost], providers: [provideTranslateService()] });
      const fixture = TestBed.createComponent(SlotHost);
      fixture.componentInstance.custom.set(custom);
      fixture.detectChanges();
      const sheet = document.body.querySelector('app-modal-sheet')!;
      return { fixture, sheet };
    }

    it('shows the plain title in both headers and no footer content without slots', () => {
      const { fixture, sheet } = slotSetup(false);
      const titles = [...sheet.querySelectorAll('h2')].map((h) => h.textContent!.trim());
      expect(titles).toEqual(['Plain', 'Plain']);
      expect(sheet.querySelector('[data-footer-start]')).toBeNull();
      expect(sheet.querySelector('[data-mobile-footer]')).toBeNull();
      fixture.destroy();
    });

    it('renders a projected title in both headers and a projected footer next to Cancel / Save', () => {
      const { fixture, sheet } = slotSetup(true);
      expect(sheet.querySelectorAll('h2 [data-custom-title]')).toHaveLength(2);
      expect(sheet.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Plain');
      const webFooter = sheet.querySelector('footer[data-web-footer]')!;
      expect(webFooter.querySelector('[data-footer-start]')!.textContent).toBe('Total: 6 h');
      expect(webFooter.textContent).toContain('common.cancel');
      expect(sheet.querySelector('[data-mobile-footer] [data-footer-start]')).not.toBeNull();
      fixture.destroy();
    });
  });
});
