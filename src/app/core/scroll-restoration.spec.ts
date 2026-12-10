import { restoreScrollWhenReady } from './scroll-restoration';

/** A window whose page height can grow, with frames run by hand. */
function fakeWindow(height: number) {
  const frames: (() => void)[] = [];
  const listeners = new Map<string, () => void>();
  const scrolls: number[] = [];
  const win = {
    innerHeight: 800,
    document: { documentElement: { scrollHeight: height } },
    requestAnimationFrame: (fn: () => void) => frames.push(fn),
    cancelAnimationFrame: () => frames.splice(0),
    addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
    scrollTo: ({ top }: { top: number }) => scrolls.push(top),
  };
  const runFrame = () => frames.splice(0).forEach((fn) => fn());
  const grow = (to: number) => (win.document.documentElement.scrollHeight = to);
  return { win: win as unknown as Window, runFrame, grow, scrolls, listeners };
}

describe('restoreScrollWhenReady', () => {
  afterEach(() => vi.useRealTimers());

  it('restores at once when the page is already tall enough', () => {
    const { win, scrolls } = fakeWindow(3000);
    restoreScrollWhenReady(win, [0, 1500]);
    expect(scrolls).toEqual([1500]);
  });

  it('waits for the page to grow before restoring (data loading after Back)', () => {
    const { win, scrolls, runFrame, grow } = fakeWindow(900);
    restoreScrollWhenReady(win, [0, 1500]);
    runFrame();
    expect(scrolls).toEqual([]);
    grow(3000);
    runFrame();
    expect(scrolls).toEqual([1500]);
    runFrame();
    expect(scrolls).toEqual([1500]);
  });

  it('scrolls as far as it can when the page never gets tall enough', () => {
    vi.useFakeTimers();
    const { win, scrolls, runFrame } = fakeWindow(900);
    restoreScrollWhenReady(win, [0, 1500], 1000);
    vi.advanceTimersByTime(1001);
    runFrame();
    expect(scrolls).toEqual([1500]);
  });

  it('gives up when the user scrolls first', () => {
    const { win, scrolls, runFrame, grow, listeners } = fakeWindow(900);
    restoreScrollWhenReady(win, [0, 1500]);
    listeners.get('wheel')!();
    grow(3000);
    runFrame();
    expect(scrolls).toEqual([]);
  });

  it('can be cancelled by the next navigation', () => {
    const { win, scrolls, runFrame, grow } = fakeWindow(900);
    const cancel = restoreScrollWhenReady(win, [0, 1500]);
    cancel();
    grow(3000);
    runFrame();
    expect(scrolls).toEqual([]);
  });
});
