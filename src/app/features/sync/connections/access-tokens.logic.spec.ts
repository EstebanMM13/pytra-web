import { accessTokenErrorKey, validTokenName } from './access-tokens.logic';

describe('accessTokenErrorKey', () => {
  it('maps the limit, validation, network and unknown failures', () => {
    expect(accessTokenErrorKey({ status: 409, error: { message: 'ACCESS_TOKEN_LIMIT' } })).toBe(
      'profile.tokens.errors.limit',
    );
    expect(accessTokenErrorKey({ status: 400 })).toBe('profile.tokens.errors.name');
    expect(accessTokenErrorKey({ status: 0 })).toBe('profile.errors.network');
    expect(accessTokenErrorKey({ status: 500 })).toBe('profile.tokens.errors.generic');
  });
});

describe('validTokenName', () => {
  it('trims and enforces the API limits', () => {
    expect(validTokenName('  Obsidian  ')).toBe('Obsidian');
    expect(validTokenName('   ')).toBeNull();
    expect(validTokenName('n'.repeat(50))).toBe('n'.repeat(50));
    expect(validTokenName('n'.repeat(51))).toBeNull();
  });
});
