/** "24 oct 2026" / "Oct 24, 2026" from an ISO date-time; null when missing or invalid. */
export function formatMediumDate(iso: string | null | undefined, lang: string): string | null {
  const time = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(time)) {
    return null;
  }
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(time));
}
