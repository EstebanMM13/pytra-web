import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Game } from '../../../core/models/game.model';
import { PENDING_PAGE_SIZE, PendingGames } from './pending-games';
import { PendingItem } from './pending-games.logic';

function item(id: number, name: string, hours = 1, category: Game['category'] = 'SINGLEPLAYER', metadataPending = false): PendingItem {
  return { source: 'steam', game: { id, name, category } as Game, hours, lastPlayedAt: null, badge: null, metadataPending };
}

describe('PendingGames', () => {
  afterEach(() => TestBed.resetTestingModule());

  let fixture: ComponentFixture<PendingGames>;

  function setup(items: PendingItem[], inputs: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideTranslateService()] });
    fixture = TestBed.createComponent(PendingGames);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('totals', [{ source: 'steam', total: items.length }]);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const cards = () => [...el().querySelectorAll('li[data-pending-game]')] as HTMLElement[];
  const search = () => el().querySelector<HTMLInputElement>('input[type="search"]');
  const button = (key: string) =>
    [...el().querySelectorAll('button')].find((b) => b.textContent?.includes(key)) as HTMLButtonElement;

  function type(text: string): void {
    search()!.value = text;
    search()!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const many = (count: number) => Array.from({ length: count }, (_, i) => item(i + 1, `Game ${i + 1}`, count - i));

  it('puts the games with most hours first', () => {
    setup([item(1, 'Few', 1), item(2, 'Many', 90)]);
    expect(cards()[0].textContent).toContain('Many');
    expect(cards()[1].textContent).toContain('Few');
  });

  /** jsdom has no layout: scrolls to the end of a list twice as tall as its box. */
  function scrollToEnd(): void {
    const list = el().querySelector('[data-pending-list]') as HTMLElement;
    Object.defineProperties(list, {
      scrollHeight: { configurable: true, value: 2000 },
      clientHeight: { configurable: true, value: 446 },
    });
    list.scrollTop = 1554;
    list.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
  }

  it('adds the next 24 games near the end of the scroll, with no "show more" button', () => {
    setup(many(PENDING_PAGE_SIZE * 2 + 5));
    expect(cards()).toHaveLength(PENDING_PAGE_SIZE);

    scrollToEnd();
    expect(cards()).toHaveLength(PENDING_PAGE_SIZE * 2);

    scrollToEnd();
    expect(cards()).toHaveLength(PENDING_PAGE_SIZE * 2 + 5);
  });

  it('searches every game, not only the visible page', () => {
    setup(many(PENDING_PAGE_SIZE + 5));
    type(`Game ${PENDING_PAGE_SIZE + 5}`);

    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain(`Game ${PENDING_PAGE_SIZE + 5}`);
  });

  it('goes back to the first page when the search changes', () => {
    setup(many(PENDING_PAGE_SIZE * 3));
    scrollToEnd();
    expect(cards()).toHaveLength(PENDING_PAGE_SIZE * 2);

    type('Game');

    expect(cards()).toHaveLength(PENDING_PAGE_SIZE);
  });

  it('says when nothing matches and clears the search', () => {
    setup(many(8));
    type('nope');

    expect(cards()).toHaveLength(0);
    expect(el().textContent).toContain('sync.pending.noMatches');
    expect(el().textContent).not.toContain('sync.pending.empty');

    button('sync.pending.clearSearch').click();
    fixture.detectChanges();

    expect(cards()).toHaveLength(8);
    expect(search()!.value).toBe('');
  });

  it('hides the toolbar on a short list', () => {
    setup(many(3));
    expect(search()).toBeNull();
  });

  it('keeps the search reachable when the list shrinks while a search is active', () => {
    setup(many(8));
    type('Game 1');
    fixture.componentRef.setInput('items', many(2));
    fixture.detectChanges();

    expect(search()).not.toBeNull();
  });

  const menuOf = (row: HTMLElement) => row.querySelector('[data-menu-trigger]') as HTMLButtonElement;
  const menuActions = () => [...document.body.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  function runAction(row: HTMLElement, action: string): void {
    menuOf(row).click();
    fixture.detectChanges();
    menuActions().find((b) => b.dataset['action'] === action)!.click();
    fixture.detectChanges();
  }

  it('emits each action with its game', () => {
    setup([item(7, 'Astro Bot')]);
    const events: string[] = [];
    fixture.componentInstance.createRun.subscribe((i) => events.push(`run:${i.game.id}`));
    fixture.componentInstance.addGame.subscribe((i) => events.push(`add:${i.game.id}`));
    fixture.componentInstance.ignoreGames.subscribe((list) => events.push(`ignore:${list.map((i) => i.game.id)}`));
    fixture.componentInstance.linkGame.subscribe((i) => events.push(`link:${i.game.id}`));

    button('steam.createRun').click();
    button('sync.pending.haveIt').click();
    runAction(cards()[0], 'add');
    runAction(cards()[0], 'ignore');

    expect(events).toEqual(['run:7', 'link:7', 'add:7', 'ignore:7']);
  });

  it('ONLINE games are added instead of offering a run they cannot have', () => {
    setup([item(7, 'Overwatch', 3, 'ONLINE')]);
    const added = vi.fn();
    fixture.componentInstance.addGame.subscribe(added);

    expect(el().querySelector('[data-create-run]')).toBeNull();
    (el().querySelector('[data-add-game]') as HTMLButtonElement).click();
    expect(added).toHaveBeenCalledTimes(1);

    menuOf(cards()[0]).click();
    fixture.detectChanges();
    expect(menuActions().map((b) => b.dataset['action'])).toEqual(['ignore']);
  });

  it('blocks the menu only on the game being processed', () => {
    setup([item(7, 'Busy', 2), item(8, 'Idle', 1)], { busyKeys: new Set(['steam:7']) });

    expect(menuOf(cards()[0]).disabled).toBe(true);
    expect(menuOf(cards()[1]).disabled).toBe(false);
  });

  describe('with two platforms', () => {
    const psn = (id: number, name: string): PendingItem => ({ ...item(id, name), source: 'psn', badge: 'PS5' });
    const options = () => [...el().querySelectorAll<HTMLButtonElement>('[role="radio"]')];

    beforeEach(() =>
      setup([item(1, 'On Steam', 5), psn(1, 'On PlayStation')], {
        totals: [
          { source: 'steam', total: 1 },
          { source: 'psn', total: 1 },
        ],
      }),
    );

    it('lists both together, also when their ids match, and filters by platform', () => {
      expect(cards()).toHaveLength(2);
      expect(el().querySelector('[data-pending-total]')?.textContent).toBe('2');
      expect(options().map((o) => o.textContent?.trim())).toEqual([
        'sync.pending.all 2',
        'steam.title 1',
        'sync.playstation 1',
      ]);

      options()[2].click();
      fixture.detectChanges();

      expect(cards().map((c) => c.textContent)).toEqual([expect.stringContaining('On PlayStation')]);
    });

    it('goes back to every game when the filtered platform is unlinked', () => {
      options()[2].click();
      fixture.componentRef.setInput('items', [item(1, 'On Steam', 5)]);
      fixture.componentRef.setInput('totals', [{ source: 'steam', total: 1 }]);
      fixture.detectChanges();

      expect(options()).toHaveLength(0);
      expect(cards()).toHaveLength(1);
    });
  });

  it('does not show the platform filter with a single platform', () => {
    setup(many(3));
    expect(el().querySelector('app-segmented')).toBeNull();
  });

  describe('selection', () => {
    const boxes = () => [...el().querySelectorAll<HTMLInputElement>('[data-pending-game] input[type="checkbox"]')];
    const bar = () => el().querySelector('[data-selection-bar]');
    const pick = (index: number) => {
      boxes()[index].click();
      fixture.detectChanges();
    };
    const selectMode = () => {
      (el().querySelector('[data-select-mode]') as HTMLButtonElement).click();
      fixture.detectChanges();
    };

    it('shows the checkboxes on phones only after "Select", and the bar once something is selected', () => {
      setup(many(3));
      expect(boxes()).toHaveLength(0);

      selectMode();
      expect(boxes()).toHaveLength(3);
      expect(bar()).toBeNull();

      pick(0);
      pick(2);
      const ignored = vi.fn();
      fixture.componentInstance.ignoreGames.subscribe(ignored);
      (el().querySelector('[data-ignore-selected]') as HTMLButtonElement).click();

      expect(ignored.mock.calls[0][0].map((i: PendingItem) => i.game.id)).toEqual([1, 3]);
    });

    it('cancel drops the selection', () => {
      setup(many(3));
      selectMode();
      pick(0);
      ([...bar()!.querySelectorAll('button')].find((b) => b.textContent?.includes('common.cancel')) as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(bar()).toBeNull();
      expect(boxes()).toHaveLength(0);
    });

    it('a game that could not be ignored stays selected', () => {
      const items = many(3);
      setup(items);
      selectMode();
      pick(0);
      pick(1);

      fixture.componentRef.setInput('busyKeys', new Set(['steam:1', 'steam:2']));
      fixture.detectChanges();
      fixture.componentRef.setInput('items', items.slice(1));
      fixture.componentRef.setInput('busyKeys', new Set());
      fixture.detectChanges();

      expect(boxes().map((b) => b.checked)).toEqual([true, false]);
      expect(bar()).not.toBeNull();
    });

    it('never counts games a search hides', () => {
      setup(many(8));
      selectMode();
      pick(0);
      type('Game 8');
      expect(bar()).toBeNull();
    });
  });

  it('shows the empty state when nothing is pending', () => {
    setup([]);
    expect(el().textContent).toContain('sync.pending.empty');
    expect(search()).toBeNull();
  });

  describe('while IGDB fills the first page', () => {
    const waiting = () => [item(1, 'Ready', 9), item(2, 'Waiting', 8, 'SINGLEPLAYER', true)];
    const status = () => el().querySelector('[role="status"]') as HTMLElement;

    it('waits with its progress instead of showing covers that are about to change', () => {
      setup(waiting(), { enriching: true });

      expect(cards()).toHaveLength(0);
      expect(el().querySelector('[data-waiting]')).not.toBeNull();
      expect(status().textContent).toContain('sync.pending.preparing');
      expect(status().querySelector<HTMLElement>('[data-progress]')!.style.width).toBe('50%');
    });

    it('opens the list as soon as the page is ready', () => {
      setup(waiting(), { enriching: true });

      fixture.componentRef.setInput('items', [item(1, 'Ready', 9), item(2, 'Waiting', 8)]);
      fixture.detectChanges();

      expect(cards()).toHaveLength(2);
      expect(el().querySelector('[data-waiting]')).toBeNull();
    });

    it('never holds the list once the fill stopped, even with games left without data', () => {
      setup(waiting(), { enriching: false });

      expect(cards()).toHaveLength(2);
      expect(el().querySelector('[data-cover-loading]')).toBeNull();
    });

    it('lets the user see the list right away, with a placeholder for the covers still to come', () => {
      setup(waiting(), { enriching: true });

      button('sync.pending.showNow').click();
      fixture.detectChanges();

      expect(cards()).toHaveLength(2);
      expect(cards()[0].querySelector('[data-cover-loading]')).toBeNull();
      expect(cards()[1].querySelector('[data-cover-loading]')).not.toBeNull();
    });
  });

  it('shows the IGDB fill with its progress', () => {
    setup([item(1, 'A')], { enriching: true, enrichmentCount: { processed: 3, total: 12 } });
    const status = el().querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent).toContain('sync.enrichment.progress');
    expect(status.querySelector<HTMLElement>('[data-progress]')!.style.width).toBe('25%');
  });
});
