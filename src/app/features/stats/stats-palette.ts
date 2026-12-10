/**
 * The stats screens' palette: brand for hours and activity, gold only for ratings, the soft danger
 * red for abandoned runs and the tried sky blue for tried ones. Bars that are not the highlighted
 * one take a dimmed brand.
 */
export const STATS_BRAND = 'var(--pt-brand-light)';
/** Bars that are not highlighted (other years, other columns). */
export const STATS_BRAND_DIM = 'color-mix(in srgb, var(--pt-brand-light) 35%, var(--pt-chart))';
/** Abandoned runs. */
export const STATS_ABANDONED = 'var(--pt-danger)';
export const STATS_GOLD = 'var(--pt-gold)';
/** Tried (PROBADO) runs, in their status sky blue. */
export const STATS_TRIED = 'var(--pt-tried)';
