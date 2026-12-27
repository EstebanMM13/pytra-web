import { AbstractControl, ValidationErrors, Validators } from '@angular/forms';

/** Most bytes (UTF-8) the API can hash (BCrypt); "ñ" takes two and an emoji four. */
export const PASSWORD_MAX_BYTES = 72;

function maxBytes(control: AbstractControl<string>): ValidationErrors | null {
  return new TextEncoder().encode(control.value ?? '').length > PASSWORD_MAX_BYTES ? { maxBytes: true } : null;
}

/** Mirrors the API's rules for a new password (ValidPassword). Not for login. */
export const newPasswordValidators = [Validators.required, Validators.minLength(8), maxBytes];

/** Message for an invalid new password. */
export function newPasswordErrorKey(control: AbstractControl<string>): string {
  return control.hasError('maxBytes') ? 'auth.resetPassword.passwordTooLong' : 'auth.resetPassword.passwordTooShort';
}
