import { Experience } from '../../core/models/experience.model';
import { Game } from '../../core/models/game.model';
import { TOUR_STEPS, litLimit, tourGame, tourLayout, tourOnlineGame, tourRun } from './tour.logic';

const game = (id: number, experienceCount: number | null, name = '') => ({ id, experienceCount, name }) as Game;

describe('tourGame', () => {
  it('picks Celeste while it has runs', () => {
    expect(tourGame([game(1, 5), game(2, 2, 'Celeste')])?.id).toBe(2);
    expect(tourGame([game(1, 5), game(2, 0, 'Celeste')])?.id).toBe(1);
  });

  it('else picks the game with the most runs, the first on a tie', () => {
    expect(tourGame([game(1, 1), game(2, 4), game(3, 4), game(4, null)])?.id).toBe(2);
  });

  it('has none without runs', () => {
    expect(tourGame([])).toBeNull();
    expect(tourGame([game(1, 0), game(2, null)])).toBeNull();
  });
});

describe('tourOnlineGame', () => {
  const online = (id: number, totalHours: number, name = '', category = 'ONLINE') => ({ id, totalHours, name, category }) as Game;

  it('picks Rocket League, else the online game with the most hours', () => {
    const games = [online(1, 30), online(2, 80), online(3, 200, '', 'HYBRID')];
    expect(tourOnlineGame(games)?.id).toBe(2);
    expect(tourOnlineGame([...games, online(4, 10, 'Rocket League')])?.id).toBe(4);
    expect(tourOnlineGame([online(3, 200, '', 'HYBRID')])).toBeNull();
  });
});

describe('tourRun', () => {
  const run = (id: number, status: string, summary: string | null = null) => ({ id, status, summary }) as Experience;

  it('prefers a completed run with its review', () => {
    expect(tourRun([run(1, 'ABANDONADO', 'x'), run(2, 'COMPLETADO'), run(3, 'COMPLETADO', 'x')])?.id).toBe(3);
    expect(tourRun([run(1, 'ABANDONADO', 'x'), run(2, 'COMPLETADO')])?.id).toBe(2);
    expect(tourRun([run(1, 'ABANDONADO')])?.id).toBe(1);
    expect(tourRun([])).toBeNull();
  });
});

describe('TOUR_STEPS', () => {
  it('opens and closes with a centred card and lights something in between', () => {
    expect(TOUR_STEPS.map((step) => !!step.target)).toEqual([false, ...Array(TOUR_STEPS.length - 2).fill(true), false]);
  });
});

describe('tourLayout', () => {
  const card = { width: 380, height: 260 };
  const web = { width: 1280, height: 800, top: 62, bottom: 0 };
  const phoneCard = { width: 351, height: 260 };
  const phone = { width: 375, height: 800, top: 56, bottom: 20 };

  it('centres the card with everything dimmed when there is no target', () => {
    expect(tourLayout(null, card, web)).toEqual({ spot: null, card: { left: 450, top: 270 } });
  });

  it('puts the card on the side with room on wide screens', () => {
    expect(tourLayout({ left: 40, top: 100, width: 600, height: 300 }, card, web).card).toEqual({ left: 662, top: 92 });
    expect(tourLayout({ left: 700, top: 100, width: 540, height: 300 }, card, web).card.left).toBe(700 - 8 - 14 - 380);
    // Full width: below, or above when there is no room below.
    expect(tourLayout({ left: 40, top: 100, width: 1200, height: 60 }, card, web).card.top).toBe(168 + 14);
    expect(tourLayout({ left: 40, top: 600, width: 1200, height: 100 }, card, web).card.top).toBe(592 - 14 - 260);
  });

  it('leaves room for the card under a wide target, and the whole height to one with the card at its side', () => {
    expect(litLimit({ left: 40, top: 300, width: 1200, height: 370 }, card, web)).toBe(800 - 12 - 260 - 14);
    expect(litLimit({ left: 40, top: 300, width: 600, height: 370 }, card, web)).toBe(788);
  });

  it('keeps light and card inside the screen for a target that fills it', () => {
    const { spot, card: at } = tourLayout({ left: 0, top: 70, width: 1280, height: 2000 }, card, web);
    expect(spot!.left).toBeGreaterThanOrEqual(0);
    expect(spot!.left + spot!.width).toBeLessThanOrEqual(1280);
    expect(spot!.top + spot!.height).toBeLessThanOrEqual(800);
    expect(at.left + card.width).toBeLessThanOrEqual(1280);
    expect(at.top + card.height).toBeLessThanOrEqual(800);
  });

  it('docks the card at the bottom on phones, over the safe area, and cuts the light above it', () => {
    const { spot, card: at } = tourLayout({ left: 20, top: 80, width: 335, height: 900 }, phoneCard, phone);
    expect(at).toEqual({ left: 12, top: 800 - 20 - 12 - 260 });
    expect(spot!.top + spot!.height).toBe(at.top - 14);
  });

  it('moves the card over a target at the bottom of a phone', () => {
    const { spot, card: at } = tourLayout({ left: 160, top: 720, width: 54, height: 54 }, phoneCard, phone);
    expect(spot).toEqual({ left: 152, top: 712, width: 70, height: 70 });
    expect(at.top + phoneCard.height).toBe(712 - 14);
  });
});
