import { LucideIconInput } from '@lucide/angular';
import { Game } from '../../core/models/game.model';
import { ICONS } from '../ui/icons';

export interface TourStep {
  /** Texts: `tour.steps.<key>.title` and `.text`. */
  key: string;
  icon: LucideIconInput;
  /** Page of the step; `game` is the detail page of the game picked by `tourGame`. */
  route: string | 'game';
  /** What the light points at (the first visible match); none: a centred card. */
  target?: string;
  /** Part of the fixed chrome: never scrolled to. */
  fixed?: boolean;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { key: 'welcome', icon: ICONS.sparkles, route: '/dashboard' },
  { key: 'home', icon: ICONS.house, route: '/dashboard', target: '[data-playing]' },
  { key: 'library', icon: ICONS.library, route: '/games', target: '[data-library-toolbar]' },
  { key: 'game', icon: ICONS.gamepad2, route: 'game', target: '[data-game-runs]' },
  { key: 'stats', icon: ICONS.chartColumn, route: '/stats', target: '[data-hub-hero]' },
  { key: 'diary', icon: ICONS.calendarDays, route: '/diary', target: '[data-calendar-card]' },
  { key: 'sync', icon: ICONS.refreshCw, route: '/sync', target: '[data-sync-accounts]' },
  { key: 'add', icon: ICONS.plus, route: '/dashboard', target: '[data-add-menu] > button', fixed: true },
  { key: 'finish', icon: ICONS.trophy, route: '/dashboard' },
];

/** The game that explains runs best: the one with the most of them (the first on a tie), or null without any. */
export function tourGame(games: readonly Game[]): Game | null {
  return games.reduce<Game | null>((best, game) => {
    const runs = game.experienceCount ?? 0;
    return runs > 0 && runs > (best?.experienceCount ?? 0) ? game : best;
  }, null);
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TourView {
  width: number;
  height: number;
  /** Bottom of the top bar: the light and the card stay below it, unless the target is in the bar. */
  top: number;
  /** Safe area at the bottom of the screen. */
  bottom: number;
}

export interface TourLayout {
  /** Lit area; null: everything dimmed. */
  spot: Box | null;
  card: { left: number; top: number };
}

/** Room between the target and the edge of the light, between the light and the card, and to the screen edges. */
export const SPOT_PAD = 8;
const GAP = 14;
const EDGE = 12;
/** Below this width (the `md` breakpoint) the card is docked instead of floating beside the target. */
const PHONE = 768;
/** Least height of the target worth lighting above a docked card. */
const MIN_LIT = 96;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/** Part of the target the light can cover, inside the screen edges. */
function litArea(target: Box, view: TourView, bottomLimit: number): Box {
  const left = Math.max(EDGE / 2, target.left - SPOT_PAD);
  const right = Math.min(view.width - EDGE / 2, target.left + target.width + SPOT_PAD);
  const top = Math.max(EDGE / 2, target.top - SPOT_PAD);
  const bottom = Math.min(bottomLimit, target.top + target.height + SPOT_PAD);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Lowest edge the target can reach without the card covering it: a card at its side leaves it the whole height. */
export function litLimit(target: Box, card: { width: number; height: number }, view: TourView): number {
  if (view.width < PHONE) return dockLimit(card, view);
  const side = card.width + SPOT_PAD + GAP + EDGE;
  const hasSide = target.left >= side || view.width - target.left - target.width >= side;
  return hasSide ? view.height - EDGE : view.height - EDGE - card.height - GAP;
}

function dockLimit(card: { height: number }, view: TourView): number {
  return view.height - view.bottom - EDGE - card.height - GAP;
}

/**
 * Where the light and the card go. Phones: the card sits at the bottom and the light is cut above it, or
 * the card goes over a target that is itself at the bottom. Wider: beside the target (right, left, below,
 * above, the first with room), or over the lower right corner of one that fills the screen.
 */
export function tourLayout(target: Box | null, card: { width: number; height: number }, view: TourView): TourLayout {
  const centred = (view.width - card.width) / 2;
  if (!target) {
    return { spot: null, card: { left: centred, top: Math.max(EDGE, (view.height - card.height) / 2) } };
  }

  if (view.width < PHONE) {
    const limit = dockLimit(card, view);
    if (target.top + Math.min(target.height, MIN_LIT) <= limit) {
      return { spot: litArea(target, view, limit), card: { left: centred, top: limit + GAP } };
    }
    const spot = litArea(target, view, view.height - EDGE / 2);
    return { spot, card: { left: centred, top: Math.max(EDGE, spot.top - GAP - card.height) } };
  }

  const spot = litArea(target, view, view.height - EDGE);
  const right = spot.left + spot.width;
  const bottom = spot.top + spot.height;
  const maxLeft = view.width - card.width - EDGE;
  const maxTop = view.height - card.height - EDGE;
  const besideTop = clamp(spot.top, view.top + EDGE, maxTop);
  // Under or over a small target the card follows its centre; it starts where a wide one does.
  const alongLeft = clamp(spot.width < card.width ? spot.left + (spot.width - card.width) / 2 : spot.left, EDGE, maxLeft);
  if (right + GAP <= maxLeft) return { spot, card: { left: right + GAP, top: besideTop } };
  if (spot.left - GAP - card.width >= EDGE) return { spot, card: { left: spot.left - GAP - card.width, top: besideTop } };
  if (bottom + GAP <= maxTop) return { spot, card: { left: alongLeft, top: bottom + GAP } };
  if (spot.top - GAP - card.height >= view.top) return { spot, card: { left: alongLeft, top: spot.top - GAP - card.height } };
  return { spot, card: { left: maxLeft - EDGE, top: maxTop - EDGE } };
}
