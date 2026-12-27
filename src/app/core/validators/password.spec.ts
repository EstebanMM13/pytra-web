import { FormControl } from '@angular/forms';
import { newPasswordErrorKey, newPasswordValidators } from './password';

describe('newPasswordValidators', () => {
  const control = (value: string) => new FormControl(value, { nonNullable: true, validators: newPasswordValidators });

  it('takes from 8 characters to 72 bytes', () => {
    expect(control('1234567').valid).toBe(false);
    expect(control('12345678').valid).toBe(true);
    expect(control('a'.repeat(72)).valid).toBe(true);
    expect(control('a'.repeat(73)).valid).toBe(false);
    expect(control('ñ'.repeat(36)).valid).toBe(true);
    expect(control('ñ'.repeat(37)).valid).toBe(false);
  });

  it('says whether it is too short or too long', () => {
    expect(newPasswordErrorKey(control('123'))).toBe('auth.resetPassword.passwordTooShort');
    expect(newPasswordErrorKey(control('a'.repeat(73)))).toBe('auth.resetPassword.passwordTooLong');
  });
});
