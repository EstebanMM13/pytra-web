import { LucideIconInput } from '@lucide/angular';
import { Experience } from '../../core/models/experience.model';
import { Game } from '../../core/models/game.model';
import { YearStat } from '../../core/models/stats.model';
import { ICONS } from '../ui/icons';

/** A part of the app as its navigation names it; `path` is its tab, lit while a step is in it. */
export interface TourSection {
  label: string;
  icon: LucideIconInput;
  path?: string;
}

const HOME: TourSection = { label: 'nav.home', icon: ICONS.house, path: '/dashboard' };
const LIBRARY: TourSection = { label: 'nav.games', icon: ICONS.library, path: '/games' };
const STATS: TourSection = { label: 'nav.stats', icon: ICONS.chartColumn, path: '/stats' };
const DIARY: TourSection = { label: 'nav.diary', icon: ICONS.calendarDays, path: '/diary' };
const SYNC: TourSection = { label: 'nav.sync', icon: ICONS.refreshCw, path: '/sync' };
const ADD: TourSection = { label: 'nav.add', icon: ICONS.plus };

export interface TourStep {
  /** Texts: `tour.steps.<key>.title` and `.text`, plus `.page` with `page`. */
  key: string;
  /** Where the step is, shown at the top of the card; none: the brand (welcome and end). */
  section?: TourSection;
  /** A page inside the section, named after it. */
  page?: boolean;
  /** Page of the step, or the one of what `tourGame`, `tourRun` (a run of that game), `tourOnlineGame` or `tourYear` picks. */
  route: string | 'game' | 'run' | 'online' | 'year';
  /** What the light points at (the first visible match); none: a centred card. */
  target?: string;
  /** Part of the fixed chrome: never scrolled to. */
  fixed?: boolean;
  /** In the page's heading: shown with the page scrolled to its top. */
  atTop?: boolean;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { key: 'welcome', route: '/dashboard' },
  { key: 'home', section: HOME, route: '/dashboard', target: '[data-playing]' },
  { key: 'library', section: LIBRARY, route: '/games', target: '[data-library-toolbar]' },
  { key: 'game', section: LIBRARY, page: true, route: 'game', target: '[data-game-runs]' },
  { key: 'run', section: LIBRARY, page: true, route: 'run', target: '[data-run-figures]' },
  { key: 'online', section: LIBRARY, page: true, route: 'online', target: 'app-online-playtime-card' },
  { key: 'stats', section: STATS, route: '/stats', target: '[data-hub-hero]' },
  { key: 'period', section: STATS, route: '/stats', target: '[data-period-button]', atTop: true },
  { key: 'year', section: STATS, page: true, route: 'year', target: '[data-hub-best]' },
  { key: 'diary', section: DIARY, route: '/diary', target: '[data-calendar-card]' },
  { key: 'sync', section: SYNC, route: '/sync', target: '[data-sync-accounts]' },
  { key: 'add', section: ADD, route: '/dashboard', target: '[data-add-menu] > button', fixed: true },
  { key: 'finish', route: '/dashboard' },
];

/** Demo games chosen for the tour: Celeste has a finished run with its review and a dropped one. */
const RUNS_GAME = 'Celeste';
const ONLINE_GAME = 'Rocket League';

/** `name` when `amount` is not 0 for it, else the game with the largest amount (the first on a tie), or null. */
function pick(games: readonly Game[], name: string, amount: (game: Game) => number): Game | null {
  const candidates = games.filter((game) => amount(game) > 0);
  return (
    candidates.find((game) => game.name === name) ??
    candidates.reduce<Game | null>((best, game) => (best && amount(best) >= amount(game) ? best : game), null)
  );
}

/** The game that explains runs: the chosen one, or the one with the most runs. */
export function tourGame(games: readonly Game[]): Game | null {
  return pick(games, RUNS_GAME, (game) => game.experienceCount ?? 0);
}

/** The game that explains online play: the chosen one, or the online game with the most hours. */
export function tourOnlineGame(games: readonly Game[]): Game | null {
  return pick(games, ONLINE_GAME, (game) => (game.category === 'ONLINE' ? (game.totalHours ?? 0) : 0));
}

/** The run to open: a completed one with its review, else a completed one, else the first. */
export function tourRun(runs: readonly Experience[]): Experience | null {
  const completed = runs.filter((run) => run.status === 'COMPLETADO');
  return completed.find((run) => run.summary) ?? completed[0] ?? runs[0] ?? null;
}

/** Runs that make a year worth showing: early in January the new one has almost none. */
const YEAR_MIN_RUNS = 5;

/** The newest year with enough runs to have its best games, or null. */
export function tourYear(years: readonly YearStat[]): number | null {
  const full = years.filter((year) => year.experienceCount >= YEAR_MIN_RUNS).map((year) => year.year);
  return full.length > 0 ? Math.max(...full) : null;
}

/** One navigation of the way to a step, and what a person would tap to make it. */
export interface TourHop {
  url: string;
  /** Its tab in the navigation, a link to it on the page, or its option in the stats period picker. */
  by: 'tab' | 'link' | 'period';
}

const GAME_PATH = /^\/games\/[^/]+/;

/** The taps that lead from one page to another through the app: a game opens from the library, a run from its game. */
export function tourTrail(from: string, to: string): TourHop[] {
  if (from === to) return [];
  const [fromPath] = from.split('?');
  const [path] = to.split('?');
  if (fromPath === path) return [{ url: to, by: 'period' }];
  if (path !== to) return [...tourTrail(from, path), { url: to, by: 'period' }];
  const game = GAME_PATH.exec(path)?.[0];
  if (!game) return [{ url: path, by: 'tab' }];
  if (path !== game) return [...tourTrail(from, game), { url: path, by: 'link' }];
  // From the library, or back from one of its runs.
  if (fromPath === '/games' || fromPath.startsWith(`${game}/`)) return [{ url: path, by: 'link' }];
  return [{ url: '/games', by: 'tab' }, { url: path, by: 'link' }];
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
  /** Bottom of the screen the card keeps clear: the phone's tab bar, or the safe area. */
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

/** `box` grown by `pad` on each side. */
export function grow({ left, top, width, height }: Box, pad: number): Box {
  return { left: left - pad, top: top - pad, width: width + pad * 2, height: height + pad * 2 };
}

/** Room between a tab and its ring, and between that ring and the edge of the screen. */
const TAB_PAD = 4;

/** Ring of a tab: tabs that touch the edge of the screen (phones) keep theirs whole inside it. */
export function tabRing(tab: Box, screen: { width: number; height: number }): Box {
  const { left, top, width, height } = grow(tab, TAB_PAD);
  const x = Math.max(TAB_PAD, left);
  const y = Math.max(TAB_PAD, top);
  return {
    left: x,
    top: y,
    width: Math.min(left + width, screen.width - TAB_PAD) - x,
    height: Math.min(top + height, screen.height - TAB_PAD) - y,
  };
}

/** Rounded rectangle as path commands: always the same ones, so CSS can animate between two of them. */
function roundRect({ left, top, width, height }: Box, radius: number): string {
  const r = Math.min(radius, width / 2, height / 2);
  const corner = (x: number, y: number) => `a${r} ${r} 0 0 1 ${x} ${y}`;
  const [w, h] = [width - r * 2, height - r * 2];
  return `M${left + r} ${top}h${w}${corner(r, r)}v${h}${corner(-r, r)}h${-w}${corner(-r, -r)}v${-h}${corner(r, -r)}Z`;
}

/** Corner radius of the light and of the lit tab (the same as their rings). */
export const SPOT_RADIUS = 18;
export const TAB_RADIUS = 12;

/** clip-path of the dimmed layer: the whole screen but the light and the lit tab. */
export function scrimPath(view: { width: number; height: number }, spot: Box, tab: Box): string {
  return `path(evenodd, "M0 0H${view.width}V${view.height}H0Z${roundRect(spot, SPOT_RADIUS)}${roundRect(tab, TAB_RADIUS)}")`;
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
