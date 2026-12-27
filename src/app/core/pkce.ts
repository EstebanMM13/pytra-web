/**
 * PKCE (RFC 7636, S256) for the Google login of the Android app. The one-time code comes back through a custom
 * URL scheme that another installed app could also register; without the verifier, which never leaves this app,
 * an intercepted code is useless.
 *
 * Kept in localStorage because Android may kill the app while the Custom Tab is open.
 */
const KEY = 'pytra_pkce';

/** How long a started login can still be finished. */
export const PKCE_TTL_MS = 10 * 60 * 1000;

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(hash));
}

/** Starts a login: remembers a new verifier (replacing any previous one) and returns its challenge. */
export async function startPkce(now: number = Date.now()): Promise<string> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await pkceChallenge(verifier);
  localStorage.setItem(KEY, JSON.stringify({ verifier, ts: now }));
  return challenge;
}

/** Verifier of the login in progress; null when this app started none (or too long ago). */
export function pendingPkceVerifier(now: number = Date.now()): string | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { verifier?: unknown; ts?: unknown } | null;
    if (typeof value?.verifier !== 'string' || typeof value.ts !== 'number') return null;
    const age = now - value.ts;
    return age >= 0 && age <= PKCE_TTL_MS ? value.verifier : null;
  } catch {
    return null;
  }
}

/** The login finished: its verifier is no longer good for anything. */
export function clearPkce(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
