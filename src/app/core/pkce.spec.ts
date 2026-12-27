import { PKCE_TTL_MS, clearPkce, pendingPkceVerifier, pkceChallenge, startPkce } from './pkce';

describe('pkce', () => {
  afterEach(() => localStorage.clear());

  it('hashes like the RFC 7636 example', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('remembers the verifier of the challenge until it is cleared or expires', async () => {
    expect(pendingPkceVerifier()).toBeNull();
    const challenge = await startPkce(1000);
    const verifier = pendingPkceVerifier(1000 + PKCE_TTL_MS)!;
    expect(await pkceChallenge(verifier)).toBe(challenge);
    expect(pendingPkceVerifier(1001 + PKCE_TTL_MS)).toBeNull();
    clearPkce();
    expect(pendingPkceVerifier(1000)).toBeNull();
  });

  it('ignores a broken stored value', () => {
    localStorage.setItem('pytra_pkce', '{nope');
    expect(pendingPkceVerifier()).toBeNull();
  });
});
