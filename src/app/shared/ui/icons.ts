import { LucideIconData } from '@lucide/angular';
/**
 * Pytra icon set v4 ("3a Volumen"): 2px stroke, 2.5 chamfers, square caps, mitred joins (limit 2),
 * an optional 20 % tint plane (fill) and an optional accent detail (class "pt-icon-accent", gold via styles.css).
 * Node order: fill, stroke, accent. Source of truth: pytra-datos/iconos v4/iconos-v4.js. Do not hand-edit paths.
 */
const SQ = { 'stroke-linecap': 'square', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '2' } as const;
const FILL = { fill: 'currentColor', 'fill-opacity': '0.2', stroke: 'none', class: 'pt-icon-fill' } as const;
type Node = LucideIconData['node'][number];
const path = (name: string, d: string, accent?: string, fill?: string): LucideIconData => {
  const node: Node[] = [];
  if (fill) node.push(['path', { d: fill, ...FILL }] as Node);
  node.push(['path', { d, ...SQ }] as Node);
  if (accent) node.push(['path', { d: accent, ...SQ, class: 'pt-icon-accent' }] as Node);
  return { name, node } as LucideIconData;
};

export const ICONS = {
  arrowRight: path('arrow-right', 'M4 12h15 M13 6l6 6-6 6'),
  arrowUpDown: path('arrow-up-down', 'M7 4v16 M3 7.5l4-4 4 4 M17 20V4 M13 16.5l4 4 4-4'),
  award: path('award', 'M6 9a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M8.5 14L7 21.5l5-3 5 3-1.5-7.5', 'M9.5 9a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0', 'M6 9a6 6 0 1 0 12 0a6 6 0 1 0 -12 0'),
  badgeCheck: path('badge-check', 'M12 2L15.1 4.4L19.1 4.9L19.6 8.9L22 12L19.6 15.1L19.1 19.1L15.1 19.6L12 22L8.9 19.6L4.9 19.1L4.4 15.1L2 12L4.4 8.9L4.9 4.9L8.9 4.4z', 'M8.5 12l2.5 2.5 4.5-5', 'M12 2L15.1 4.4L19.1 4.9L19.6 8.9L22 12L19.6 15.1L19.1 19.1L15.1 19.6L12 22L8.9 19.6L4.9 19.1L4.4 15.1L2 12L4.4 8.9L4.9 4.9L8.9 4.4z'),
  building: path('building', 'M5 21V5.5L7.5 3h5L15 5.5V21 M15 9h2.5L20 11.5V21 M3 21h18 M9 7h2 M9 11h2', 'M9 15h2', 'M5 21V5.5L7.5 3h5L15 5.5V21z'),
  calendar: path('calendar', 'M4 7.5L6.5 5h11L20 7.5v11L17.5 21h-11L4 18.5z M4 10h16 M8 3v4', 'M16 3v4', 'M4 7.5L6.5 5h11L20 7.5V10H4z'),
  calendarDays: path('calendar-days', 'M4 7.5L6.5 5h11L20 7.5v11L17.5 21h-11L4 18.5z M4 10h16 M8 3v4 M16 3v4 M8 14h.01 M12 14h.01 M16 14h.01 M8 17.5h.01', 'M12 17.5h.01', 'M4 7.5L6.5 5h11L20 7.5V10H4z'),
  category: path('category', 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10', 'M8 5l8 4', 'M12 11l8-4v10l-8 4z'),
  chartColumn: path('chart-column', 'M3 3v15.5L5.5 21H21 M8 17v-3 M12.5 17V10', 'M17 17V6', 'M8 17v-3h4.5v3z'),
  check: path('check', 'M5 12.5l4.5 4.5L19 7'),
  chevronDown: path('chevron-down', 'M6 9l6 6 6-6'),
  chevronLeft: path('chevron-left', 'M15 18l-6-6 6-6'),
  chevronRight: path('chevron-right', 'M9 18l6-6-6-6'),
  circleAlert: path('circle-alert', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 7.5v5', 'M12 16h.01', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  circleCheck: path('circle-check', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M8.5 12l2.5 2.5 4.5-5', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  circlePlay: path('circle-play', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M10 8.5v7l5.5-3.5z', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  circleX: path('circle-x', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M9 9l6 6 M15 9l-6 6', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  circleEye: path('circle-eye', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M6.5 12l3-3h5l3 3-3 3h-5z M12 12h.01', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  clock: path('clock', 'M15.08 3.54A9 9 0 1 1 8.92 3.54 M12 8v4l3 2', 'M12 3.5h.01', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  combine: path('combine', 'M7.5 4.75h3l1.5 1.5v3.5l-1.5 1.5h-3l-1.5-1.5v-3.5z M3 20v-1l3.5-3.5h5l3.5 3.5v1 M17 7a5 5 0 0 1 0 7', 'M20 4.5a9 9 0 0 1 0 12', 'M7.5 4.75h3l1.5 1.5v3.5l-1.5 1.5h-3l-1.5-1.5v-3.5z'),
  data: path('data', 'M4 5.5C4 4 7.5 3 12 3s8 1 8 2.5v13c0 1.5-3.5 2.5-8 2.5s-8-1-8-2.5z M4 12c0 1.5 3.5 2.5 8 2.5s8-1 8-2.5', 'M4 5.5c0 1.5 3.5 2.5 8 2.5s8-1 8-2.5', 'M4 5.5C4 4 7.5 3 12 3s8 1 8 2.5v13c0 1.5-3.5 2.5-8 2.5s-8-1-8-2.5z'),
  download: path('download', 'M12 3v12 M7 10l5 5 5-5', 'M4 21h16'),
  // Not in the v4 source: the three dots of the "more actions" menus.
  ellipsis: path('ellipsis', 'M5 12h.01 M12 12h.01 M19 12h.01'),
  eras: path('eras', 'M2 19h20 M5 19v-3 M19 19v-3 M12 19V4', 'M12 4h6l-1.5 2.5L18 9h-6z', 'M12 4h6l-1.5 2.5L18 9h-6z'),
  eye: path('eye', 'M2 12l5-5.5h10l5 5.5-5 5.5H7z', 'M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0', 'M2 12l5-5.5h10l5 5.5-5 5.5H7z'),
  eyeOff: path('eye-off', 'M2 12l5-5.5h8.5 M22 12l-5 5.5H8.5', 'M3 3l18 18'),
  flame: path('flame', 'M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8a7 7 0 0 0 7 7z', 'M12 19a2.5 2.5 0 0 0 2.5-2.5c0-1.5-1-2.5-2.5-4-1.5 1.5-2.5 2.5-2.5 4A2.5 2.5 0 0 0 12 19z', 'M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8a7 7 0 0 0 7 7z'),
  gamepad2: path('gamepad2', 'M7.5 6.5h9l4.5 4.5v3.5L18.5 17h-2L14 15h-4l-2.5 2h-2L3 14.5V11z M7.5 10v4 M5.5 12h4', 'M15.5 10.5h.01 M18 12.5h.01', 'M7.5 6.5h9l4.5 4.5v3.5L18.5 17h-2L14 15h-4l-2.5 2h-2L3 14.5V11z'),
  genres: path('genres', 'M6.5 3.5l3.5 6H3z M14.25 6.5a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0 -6.5 0 M3.5 14h6v6.5h-6z', 'M14.5 14.5l6 6 M20.5 14.5l-6 6', 'M6.5 3.5l3.5 6H3z M3.5 14h6v6.5h-6z'),
  globe: path('globe', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18', 'M3 12h18', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  habits: path('habits', 'M20 12a8 8 0 1 1-2.35-5.65 M20 3.5v4h-4', 'M12 9v3l2 1.5', 'M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'),
  hourglass: path('hourglass', 'M6 3h12 M6 21h12 M7 3v4l5 5 5-5V3 M7 21v-4l5-5 5 5v4', 'M10 19h4', 'M7 21v-4l5-5 5 5v4z'),
  house: path('house', 'M9 20.5H6l-2.5-2.5V10L12 3.5l8.5 6.5v8l-2.5 2.5H15', 'M12 16v4.5', 'M3.5 10L12 3.5l8.5 6.5v8l-2.5 2.5h-12L3.5 18z'),
  import: path('import', 'M3 14h5l1.5 2.5h5L16 14h5v4.5L18.5 21h-13L3 18.5z', 'M12 3v8.5 M8.5 8L12 11.5 15.5 8', 'M3 14h5l1.5 2.5h5L16 14h5v4.5L18.5 21h-13L3 18.5z'),
  info: path('info', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 11v5', 'M12 8h.01', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  install: path('install', 'M8.5 2H15.5L18 4.5V19.5L15.5 22H8.5L6 19.5V4.5z M10.5 18.5h3', 'M12 6v7 M9 10l3 3 3-3', 'M8.5 2H15.5L18 4.5V19.5L15.5 22H8.5L6 19.5V4.5z'),
  layoutGrid: path('layout-grid', 'M4.5 3H8.5L10 4.5V8.5L8.5 10H4.5L3 8.5V4.5z M4.5 14H8.5L10 15.5V19.5L8.5 21H4.5L3 19.5V15.5z M15.5 14H19.5L21 15.5V19.5L19.5 21H15.5L14 19.5V15.5z', 'M15.5 3H19.5L21 4.5V8.5L19.5 10H15.5L14 8.5V4.5z', 'M4.5 14H8.5L10 15.5V19.5L8.5 21H4.5L3 19.5V15.5z M15.5 14H19.5L21 15.5V19.5L19.5 21H15.5L14 19.5V15.5z'),
  /** The library (Biblioteca): two upright books and a leaning one on a shelf. */
  library: path(
    'library',
    'M4 5.5L4.5 5H6.5L7 5.5V19H4z M8.5 3.5L9 3H11.5L12 3.5V19H8.5z M13.4 6.6L15.3 5.9L19.6 18.1L17.3 18.9z M3 21h18',
    'M8.5 7h3.5 M8.5 15h3.5',
    'M8.5 3.5L9 3H11.5L12 3.5V19H8.5z',
  ),
  list: path('list', 'M8 6h13 M8 12h13 M8 18h13 M3 12h.01 M3 18h.01', 'M3 6h.01'),
  loaderCircle: path('loader-circle', 'M21 12a9 9 0 1 1-6.2-8.6'),
  logOut: path('log-out', 'M9 21H6.5L4 18.5v-13L6.5 3H9 M21 12H9', 'M16 17l5-5-5-5', 'M9 21H6.5L4 18.5v-13L6.5 3H9z'),
  minus: path('minus', 'M5 12h14'),
  monitor: path('monitor', 'M5.5 4h13L21 6.5v7L18.5 16h-13L3 13.5v-7z M12 16v5', 'M8 21h8', 'M5.5 4h13L21 6.5v7L18.5 16h-13L3 13.5v-7z'),
  moon: path('moon', 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z', 'M18 5h.01', 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
  notebookPen: path('notebook-pen', 'M6.5 3h10L19 5.5v13L16.5 21h-10L5 19.5v-15z M9 3v18', 'M13 3v6l2-1.5 2 1.5V3', 'M9 3h7.5L19 5.5v13L16.5 21H9z'),
  pencil: path('pencil', 'M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4', 'M4 20h4L19 9l-4-4L4 16z'),
  // Exception to the v4 source: platinum keeps the v3 trophy with a diamond (user preference), not the v4 gem.
  platinum: path('platinum', 'M7 4h10v5.5L14 13h-4L7 9.5z M7 6H4v2l2.5 2.5h1.3 M17 6h3v2l-2.5 2.5h-1.3 M12 13v4 M8 21v-1.5l2.5-2.5h3l2.5 2.5V21z', 'M12 6l1.5 2-1.5 2-1.5-2z'),
  play: path('play', 'M7 4v16l13-8z', undefined, 'M7 4v16l13-8z'),
  plus: path('plus', 'M12 5v14 M5 12h14'),
  rated: path('rated', 'M7.5 4H16.5L19 6.5V18.5L16.5 21H7.5L5 18.5V6.5z M9 2.5h6v3H9z', 'M12 9.5l1.2 2.4 2.6.4-1.9 1.8.45 2.6L12 15.5l-2.35 1.2.45-2.6-1.9-1.8 2.6-.4z', 'M7.5 4H16.5L19 6.5V18.5L16.5 21H7.5L5 18.5V6.5z'),
  refreshCw: path('refresh-cw', 'M21 12a9 9 0 0 1-15.5 6.2L3 16 M3 12a9 9 0 0 1 15.5-6.2L21 8', 'M21 3v5h-5 M3 21v-5h5'),
  repeat: path('repeat', 'M3 11V8.5L5.5 6H21 M21 13v2.5L18.5 18H3', 'M17 2l4 4-4 4 M7 22l-4-4 4-4'),
  sagas: path('sagas', 'M3 3h5v17H3z M9.5 3h5v17h-5z M16 3h5v17h-5z M2 22h20', 'M5.5 16h.01 M12 13h.01 M12 16h.01 M18.5 10h.01 M18.5 13h.01 M18.5 16h.01', 'M3 3h5v17H3z M9.5 3h5v17h-5z M16 3h5v17h-5z'),
  search: path('search', 'M8 3.5h5l3.5 3.5v5L13 15.5H8L4.5 12V7z M16 15l4 4', undefined, 'M8 3.5h5l3.5 3.5v5L13 15.5H8L4.5 12V7z'),
  singlePlayer: path('single-player', 'M10.75 2.5h2.5l1.25 1.25v2.5L13.25 7.5h-2.5L9.5 6.25v-2.5z M6.5 11h11l4 4v3L19 20.5h-2l-2-2H9l-2 2H5L2.5 18v-3z M7 14v3 M5.5 15.5h3', 'M17 15.5h.01', 'M6.5 11h11l4 4v3L19 20.5h-2l-2-2H9l-2 2H5L2.5 18v-3z'),
  slidersHorizontal: path('sliders-horizontal', 'M3 6h11 M18 6h3 M3 12h3 M10 12h11 M3 18h11 M18 18h3 M8 10v4 M16 16v4', 'M16 4v4'),
  sparkles: path('sparkles', 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z', 'M19 4h.01', 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'),
  spread: path('spread', 'M2 20h20 M3 19c4 0 5-13 9-13s5 13 9 13', 'M12 6v14', 'M3 19c4 0 5-13 9-13s5 13 9 13z'),
  star: path('star', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', undefined, 'M12 3v14l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'),
  sun: path('sun', 'M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4', 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0', 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'),
  target: path('target', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0', 'M12 12h.01', 'M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'),
  trash: path('trash', 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14', 'M10 11v6 M14 11v6', 'M6 7l1 14h10l1-14z'),
  trendingDown: path('trending-down', 'M3 7l6 6 4-4 8 8', 'M15 17h6v-6'),
  trophy: path('trophy', 'M7 4h10v5.5L14 13h-4L7 9.5z M7 6H4v2l2.5 2.5h1.3 M17 6h3v2l-2.5 2.5h-1.3 M12 13v4 M8 21v-1.5l2.5-2.5h3l2.5 2.5V21z', 'M12 5.5l.75 1.5 1.6.25-1.15 1.1.3 1.6-1.5-.8-1.5.8.3-1.6-1.15-1.1 1.6-.25z', 'M7 4h10v5.5L14 13h-4L7 9.5z'),
  user: path('user', 'M10.5 3.5h3L15 5v3.5L13.5 10h-3L9 8.5V5z M4.5 20v-1L8 15.5h8l3.5 3.5v1', undefined, 'M10.5 3.5h3L15 5v3.5L13.5 10h-3L9 8.5V5z M4.5 20v-1L8 15.5h8l3.5 3.5v1z'),
  wandSparkles: path('wand-sparkles', 'M3 21L15 9 M13 7l4 4', 'M19 3v4 M17 5h4'),
  wifi: path('wifi', 'M2 9a15 15 0 0 1 20 0 M5.5 12.5a10 10 0 0 1 13 0 M9 16a5 5 0 0 1 6 0', 'M12 19.5h.01'),
  x: path('x', 'M6 6l12 12 M18 6L6 18'),
  years: path('years', 'M4 7.5L6.5 5h11L20 7.5v11L17.5 21h-11L4 18.5z M4 10h16 M8 3v4 M16 3v4 M8 17.5v-1.5 M12 17.5v-4', 'M16 17.5V12', 'M4 7.5L6.5 5h11L20 7.5V10H4z'),
};

/**
 * Custom achievement icons, keyed by achievement id.
 * `legend` is the stroked fallback (locked state); unlocked Pytriarca renders <app-legend-trophy>.
 */
export const ACHIEVEMENT_ICONS: Partial<Record<string, LucideIconData>> = {
  collector25: path('achievement-collector25', 'M6 3h12v13.5L15.5 19v2h-7v-2L6 16.5z', 'M9.5 7h5v4.5h-5z', 'M6 3h12v13.5L15.5 19h-7L6 16.5z'),
  collector50: path('achievement-collector50', 'M9 6V5.5L11.5 3h5L19 5.5v7L16.5 15H15 M5 6h10v12l-2.5 2.5h-5L5 18z', 'M8 9h4v4H8z', 'M5 6h10v12l-2.5 2.5h-5L5 18z'),
  collector100: path('achievement-collector100', 'M3 21h18 M5 21V8h3.5v13 M10.25 21V4h3.5v17 M15.5 21V9H19v12 M5 11h3.5 M15.5 12H19', 'M10.25 7h3.5', 'M10.25 21V4h3.5v17z'),
  runs10: path('achievement-runs10', 'M5.5 3h13L21 5.5v13L18.5 21h-13L3 18.5v-13z', 'M10 8.5v7l6-3.5z', 'M5.5 3h13L21 5.5v13L18.5 21h-13L3 18.5v-13z'),
  runs50: path('achievement-runs50', 'M7.5 6.5h9l4.5 4.5v3.5L18.5 17h-2L14 15h-4l-2.5 2h-2L3 14.5V11z M7.5 10v4 M5.5 12h4', 'M15.5 10.5h.01 M18 12.5h.01', 'M7.5 6.5h9l4.5 4.5v3.5L18.5 17h-2L14 15h-4l-2.5 2h-2L3 14.5V11z'),
  runs100: path('achievement-runs100', 'M7.5 9h9l4.5 4.5V15l-2.5 2.5h-2l-2-2h-5l-2 2h-2L3 15v-1.5z M7.5 11.5v3 M6 13h3', 'M8 6V2.5l2 1.5 2-2.5 2 2.5 2-1.5V6z', 'M7.5 9h9l4.5 4.5V15l-2.5 2.5h-2l-2-2h-5l-2 2h-2L3 15v-1.5z'),
  runs250: path('achievement-runs250', 'M9.5 5H18.5L21 7.5V16.5L18.5 19H9.5L7 16.5V7.5z M2 8h2 M2 12h2 M2 16h2', 'M12 9v6l5-3z', 'M9.5 5H18.5L21 7.5V16.5L18.5 19H9.5L7 16.5V7.5z'),
  completed10: path('achievement-completed10', 'M5 21V3 M5 4h12l-2.5 4 2.5 4H5', 'M3 21h4', 'M5 4h12l-2.5 4 2.5 4H5z'),
  completed25: path('achievement-completed25', 'M5 21V3 M5 4h13v9H5', 'M8.5 8.5l2 2 4-4', 'M5 4h13v9H5z'),
  completed100: path('achievement-completed100', 'M8.5 3H15.5L18 5.5V18.5L15.5 21H8.5L6 18.5V5.5z M9 7h6 M9.5 10.5h5 M9 14h6', 'M10 17.5h4', 'M8.5 3H15.5L18 5.5V18.5L15.5 21H8.5L6 18.5V5.5z'),
  firstReplay: path('achievement-first-replay', 'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5', 'M10.5 9.5l2-1.5v8', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  replays5: path('achievement-replays5', 'M20.5 9A9 9 0 0 0 4.6 7 M3.5 15a9 9 0 0 0 15.9 2 M20.5 4v5h-5 M3.5 20v-5h5', 'M10 9v6l5-3z', 'M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0'),
  replays10: path('achievement-replays10', 'M20.5 9A9 9 0 0 0 4.6 7 M3.5 15a9 9 0 0 0 15.9 2 M20.5 4v5h-5 M3.5 20v-5h5', 'M12 16l-4-4v-2l1.5-1.5h1L12 10l1.5-1.5h1L16 10v2z', 'M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0'),
  firstFullCompletion: path('achievement-first-full-completion', 'M4.5 7h12L19 9.5v5L16.5 17h-12L2 14.5v-5z M22 10.5v3', 'M6 10.5v3 M10.5 10.5v3 M15 10.5v3', 'M4.5 7h12L19 9.5v5L16.5 17h-12L2 14.5v-5z'),
  fullCompletion5: path('achievement-full-completion5', 'M3.5 4H17.5L19 5.5V8.5L17.5 10H3.5L2 8.5V5.5z M22 6v2 M3.5 14H17.5L19 15.5V18.5L17.5 20H3.5L2 18.5V15.5z M22 16v2 M6 7h.01 M10.5 7h.01 M15 7h.01', 'M6 17h.01 M10.5 17h.01 M15 17h.01', 'M3.5 4H17.5L19 5.5V8.5L17.5 10H3.5L2 8.5V5.5z M3.5 14H17.5L19 15.5V18.5L17.5 20H3.5L2 18.5V15.5z'),
  fullCompletion10: path('achievement-full-completion10', 'M4.5 7h12L19 9.5v5L16.5 17h-12L2 14.5v-5z M22 10.5v3', 'M11.5 9l-2.5 3h3.5l-2.5 3', 'M4.5 7h12L19 9.5v5L16.5 17h-12L2 14.5v-5z'),
  fullCompletion25: path('achievement-full-completion25', 'M4.5 9h12l2.5 2.5v5L16.5 19h-12L2 16.5v-5z M22 12.5v3 M11.5 11l-2.5 3h3.5l-2.5 3', 'M6 3l1 2 M10.5 2v2.5 M15 3l-1 2', 'M4.5 9h12l2.5 2.5v5L16.5 19h-12L2 16.5v-5z'),
  hours100: path('achievement-hours100', 'M15.08 3.54A9 9 0 1 1 8.92 3.54 M12 8v4l3 2', 'M12 3.5h.01', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  hours500: path('achievement-hours500', 'M7 13a7 7 0 1 0 14 0a7 7 0 1 0 -14 0 M14 9v4l2.5 1.5', 'M2 9h3 M1.5 13h3 M2 17h3', 'M7 13a7 7 0 1 0 14 0a7 7 0 1 0 -14 0'),
  hours1000: path('achievement-hours1000', 'M6 3h12 M6 21h12 M7 3v3.5L12 12l5-5.5V3 M7 21v-3.5L12 12l5 5.5V21', 'M9.5 18.5h5', 'M7 21v-3.5L12 12l5 5.5V21z'),
  hours2500: path('achievement-hours2500', 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M9.5 6.5v1.8L12 12l2.5-3.7V6.5 M9.5 17.5v-1.8L12 12l2.5 3.7v1.8', 'M8.5 6.5h7 M8.5 17.5h7', 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0'),
  marathon50: path('achievement-marathon50', 'M5 14a7 7 0 1 0 14 0a7 7 0 1 0 -14 0 M10 3h4 M12 3v4 M18 8l1.5-1.5', 'M12 14v-3.5', 'M5 14a7 7 0 1 0 14 0a7 7 0 1 0 -14 0'),
  marathon: path('achievement-marathon', 'M8 21c0-5 8-4 8-9s-8-4-8-9 M18 2v6', 'M18 2h3.5l-1 1.5 1 1.5H18'),
  marathon250: path('achievement-marathon250', 'M2 20l7-11 4 6 3-4 6 9z M9 9V3.5', 'M9 3.5h4.5l-1.2 1.5 1.2 1.5H9', 'M2 20l7-11 4 6 3-4 6 9z'),
  critic: path('achievement-critic', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', undefined, 'M12 3v14l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'),
  perfectTen: path('achievement-perfect-ten', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12.6 12a2.2 4 0 1 0 4.4 0a2.2 4 0 1 0 -4.4 0', 'M8 9.5l1.8-1.5v8', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  masterpieces: path('achievement-masterpieces', 'M12 20l-8-8V8.5l3-3h2.5L12 8l2.5-2.5H17l3 3V12z', 'M12 10.5v4 M10 12.5h4', 'M12 20l-8-8V8.5l3-3h2.5L12 8l2.5-2.5H17l3 3V12z'),
  harshCritic: path('achievement-harsh-critic', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', 'M12 3l-1 5.5 2 3L12 17'),
  firstPlatinum: path('achievement-first-platinum', 'M7 4h10v5.5L14 13h-4L7 9.5z M7 6H4v2l2.5 2.5h1.3 M17 6h3v2l-2.5 2.5h-1.3 M12 13v4 M8 21v-1.5l2.5-2.5h3l2.5 2.5V21z', 'M12 6l1.5 2-1.5 2-1.5-2z', 'M7 4h10v5.5L14 13h-4L7 9.5z'),
  platinum5: path('achievement-platinum5', 'M6.5 4h11l3.5 5-9 11L3 9z M3 9h18', 'M12 20L8.5 9l2-5 M12 20l3.5-11-2-5', 'M3 9h18l-9 11z'),
  platinumHunter: path('achievement-platinum-hunter', 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z', 'M5 21h14', 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z'),
  platinum25: path('achievement-platinum25', 'M6.5 3H17.5L20 5.5V18.5L17.5 21H6.5L4 18.5V5.5z M4 12h16 M13.5 6h3v1.5L15.5 8.5h-1L13.5 7.5z M15 9v1 M7.5 15h3v1.5L9.5 17.5h-1L7.5 16.5z M9 18v1 M13.5 15h3v1.5L15.5 17.5h-1L13.5 16.5z M15 18v1', 'M7.5 6h3v1.5L9.5 8.5h-1L7.5 7.5z M9 9v1', 'M6.5 3H17.5L20 5.5V18.5L17.5 21H6.5L4 18.5V5.5z'),
  sagaComplete: path('achievement-saga-complete', 'M3 3h5v17H3z M9.5 3h5v17h-5z M16 3h5v17h-5z M2 22h20', 'M5.5 16h.01 M12 16h.01 M18.5 16h.01 M17 10l1.5 1.5 2.5-3', 'M3 3h5v17H3z M9.5 3h5v17h-5z M16 3h5v17h-5z'),
  sagaTrilogy: path('achievement-saga-trilogy', 'M3 4h5v16H3z M9.5 4h5v16h-5z M16 4h5v16h-5z M3 8h5 M16 8h5 M3 16h5 M16 16h5', 'M9.5 8h5 M9.5 16h5', 'M9.5 4h5v16h-5z'),
  platforms: path('achievement-platforms', 'M3.5 4H13.5L15 5.5V12.5L13.5 14H3.5L2 12.5V5.5z M5.5 18h6 M8.5 14v4 M17 7h5v14h-5z', 'M19.5 17.5h.01', 'M3.5 4H13.5L15 5.5V12.5L13.5 14H3.5L2 12.5V5.5z'),
  allPlatforms: path('achievement-all-platforms', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18', 'M3 12h18', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
  years3: path('achievement-years3', 'M4 7.5L6.5 5h11L20 7.5v11L17.5 21h-11L4 18.5z M4 10h16 M8 3v4 M16 3v4 M8 15.5h.01 M12 15.5h.01', 'M16 15.5h.01', 'M4 7.5L6.5 5h11L20 7.5V10H4z'),
  veteran: path('achievement-veteran', 'M4 7.5L6.5 5h11L20 7.5v11L17.5 21h-11L4 18.5z M4 10h16 M8 3v4 M16 3v4', 'M12 12.5l1.1 2.2 2.4.3-1.8 1.6.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.6 2.4-.3z', 'M4 7.5L6.5 5h11L20 7.5V10H4z'),
  // A tall "10" nearly the icon's height, between two light laurel branches (two leaves each, low and
  // outward) so the number stays legible at small sizes.
  years10: path(
    'achievement-years10',
    'M6.5 21C3 19 1.5 15.5 2 11 M17.5 21c3.5-2 5-5.5 4.5-10 M2.2 15l2.3-.3 M3.8 18.6l1.9-1.3 M21.8 15l-2.3-.3 M20.2 18.6l-1.9-1.3 M11.5 11a3 6.5 0 1 0 6 0a3 6.5 0 1 0 -6 0',
    'M7.5 7l2.5-2.5v13',
  ),
  streak3: path('achievement-streak3', 'M13 2L5 13.5h6L10 22l8-11.5h-6z', undefined, 'M13 2L5 13.5h6L10 22l8-11.5h-6z'),
  streak5: path('achievement-streak5', 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0', 'M13 5l-5 8h4l-1 6 5-8h-4z', 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0'),
  onlineDebut: path('achievement-online-debut', 'M12 11v10 M9 21h6 M8 5.5a5 5 0 0 0 0 7 M16 5.5a5 5 0 0 1 0 7 M5 2.5a9.5 9.5 0 0 0 0 13 M19 2.5a9.5 9.5 0 0 1 0 13', 'M10 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0'),
  variety: path('achievement-variety', 'M5.5 3H18.5L21 5.5V18.5L18.5 21H5.5L3 18.5V5.5z M8 8h.01 M16 16h.01 M16 8h.01 M8 16h.01', 'M12 12h.01', 'M5.5 3H18.5L21 5.5V18.5L18.5 21H5.5L3 18.5V5.5z'),
  online100: path('achievement-online100', 'M4.5 4H19.5L21 5.5V8.5L19.5 10H4.5L3 8.5V5.5z M4.5 14H19.5L21 15.5V18.5L19.5 20H4.5L3 18.5V15.5z M7 17h.01 M11 7h6 M11 17h6', 'M7 7h.01', 'M4.5 4H19.5L21 5.5V8.5L19.5 10H4.5L3 8.5V5.5z M4.5 14H19.5L21 15.5V18.5L19.5 20H4.5L3 18.5V15.5z'),
  online500: path('achievement-online500', 'M10.5 4.25h3l1.5 1.5v3.5l-1.5 1.5h-3l-1.5-1.5v-3.5z M5 21v-1l3.5-3.5h7L19 20v1 M20 14.5a5.5 5.5 0 0 1 2.5 4.5 M4 14.5A5.5 5.5 0 0 0 1.5 19', 'M18.5 5a3 3 0 0 1 0 5.5 M5.5 5a3 3 0 0 0 0 5.5', 'M10.5 4.25h3l1.5 1.5v3.5l-1.5 1.5h-3l-1.5-1.5v-3.5z'),
  multitasker: path('achievement-multitasker', 'M3.5 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M9.5 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M15.5 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M6 11.5A7 7 0 0 1 8.5 7.5 M15.5 7.5A7 7 0 0 1 18 11.5', 'M9.5 20h5', 'M9.5 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0'),
  perfectionist: path('achievement-perfectionist', 'M12 3l8 3v6.5L15 19l-3 2-3-2-5-6.5V6z', 'M8.5 12l2.5 2.5 4.5-5', 'M12 3l8 3v6.5L15 19l-3 2-3-2-5-6.5V6z'),
  legend: path('achievement-legend', 'M7 3.5v10l9.5-5z M5.5 21v-2l2.5-2.5h8l2.5 2.5v2z', 'M12 13.5v3', 'M7 3.5v10l9.5-5z'),
};
