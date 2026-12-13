/**
 * The duncit.com sign-in: the token a Duncit phone-OTP login returns, kept in
 * this browser so a visitor who signed in to comment stays signed in on every
 * app page. Storage can be switched off (private mode, a blocked site); then
 * the visitor is simply signed out, and the reason is logged.
 */
export const TOKEN_KEY = 'duncit_web_token';
export const NAME_KEY = 'duncit_web_name';

function read(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch (error) {
    console.warn('duncit.com sign-in storage unavailable', error);
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key, value);
  } catch (error) {
    console.warn('duncit.com sign-in storage unavailable', error);
  }
}

export const readToken = (): string | null => read(TOKEN_KEY) || null;
export const readName = (): string => read(NAME_KEY) ?? '';
export const isSignedIn = (): boolean => readToken() !== null;

export function saveSession(token: string, name: string): void {
  write(TOKEN_KEY, token);
  write(NAME_KEY, name);
}

export function clearSession(): void {
  write(TOKEN_KEY, null);
  write(NAME_KEY, null);
}
