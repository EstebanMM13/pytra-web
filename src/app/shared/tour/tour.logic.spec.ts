import { Experience } from '../../core/models/experience.model';
import { Game } from '../../core/models/game.model';
import { YearStat } from '../../core/models/stats.model';
import { TOUR_STEPS, litLimit, tourGame, tourLayout, scrimPath, tabRing, tourOnlineGame, tourRun, tourTrail, tourYear } from './tour.logic';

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

describe('tourYear', () => {
  const year = (value: number, experienceCount: number) => ({ year: value, experienceCount }) as YearStat;

  it('picks the newest year with enough runs', () => {
    expect(tourYear([year(2024, 30), year(2026, 2), year(2025, 5)])).toBe(2025);
    expect(tourYear([year(2026, 2)])).toBeNull();
  });
});

describe('tabRing', () => {
  it('leaves room around the tab but never leaves the screen', () => {
    const screen = { width: 375, height: 760 };
    expect(tabRing({ left: 100, top: 700, width: 70, height: 40 }, screen)).toEqual({ left: 96, top: 696, width: 78, height: 48 });
    expect(tabRing({ left: 0, top: 705, width: 75, height: 55 }, screen)).toEqual({ left: 4, top: 701, width: 75, height: 55 });
    expect(tabRing({ left: 300, top: 705, width: 75, height: 40 }, screen)).toEqual({ left: 296, top: 701, width: 75, height: 48 });
  });
});

describe('tourTrail', () => {
  const trail = (from: string, to: string) => tourTrail(from, to).map((hop) => `${hop.by} ${hop.url}`);

  it('goes to a section by its tab and to a game through the library', () => {
    expect(trail('/dashboard', '/games')).toEqual(['tab /games']);
    expect(trail('/games', '/games/7')).toEqual(['link /games/7']);
    expect(trail('/games/7/experiences/70', '/games/9')).toEqual(['tab /games', 'link /games/9']);
    expect(trail('/games/7', '/games')).toEqual(['tab /games']);
  });

  it('opens a run from its game and goes back to it', () => {
    expect(trail('/games/7', '/games/7/experiences/70')).toEqual(['link /games/7/experiences/70']);
    expect(trail('/games/7/experiences/70', '/games/7')).toEqual(['link /games/7']);
  });

  it('changes the year with the period picker', () => {
    expect(trail('/stats', '/stats?year=2025')).toEqual(['period /stats?year=2025']);
    expect(trail('/stats?year=2025', '/stats')).toEqual(['period /stats']);
    expect(trail('/diary', '/stats?year=2025')).toEqual(['tab /stats', 'period /stats?year=2025']);
    expect(trail('/stats', '/stats')).toEqual([]);
  });
});

describe('scrimPath', () => {
  it('has the same commands for an open and a closed hole, so it can animate', () => {
    const view = { width: 100, height: 200 };
    const commands = (width: number) => scrimPath(view, { left: 5, top: 5, width, height: width }, { left: 0, top: 0, width: 0, height: 0 }).replace(/[^a-zA-Z]/g, '');
    expect(commands(60)).toBe(commands(0));
    expect(scrimPath(view, { left: 5, top: 5, width: 0, height: 0 }, { left: 0, top: 0, width: 0, height: 0 })).not.toContain('NaN');
  });
});

describe('TOUR_STEPS', () => {
  it('opens and closes with a centred card and lights something, in a named section, in between', () => {
    expect(TOUR_STEPS.map((step) => !!step.section)).toEqual(TOUR_STEPS.map((step) => !!step.target));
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
