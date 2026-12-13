// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSession, isSignedIn, NAME_KEY, readName, readToken, saveSession, TOKEN_KEY } from '../session';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('session', () => {
  it('keeps the token and first name, and forgets them on sign-out', () => {
    expect(isSignedIn()).toBe(false);
    expect(readName()).toBe('');
    saveSession('tok', 'Asha');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(localStorage.getItem(NAME_KEY)).toBe('Asha');
    expect(readToken()).toBe('tok');
    expect(isSignedIn()).toBe(true);
    clearSession();
    expect(readToken()).toBeNull();
    expect(isSignedIn()).toBe(false);
  });

  it('treats an empty token as signed out', () => {
    localStorage.setItem(TOKEN_KEY, '');
    expect(readToken()).toBeNull();
  });

  it('is signed out, and says why, when the browser refuses storage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readToken()).toBeNull();
    saveSession('tok', 'Asha');
    expect(warn).toHaveBeenCalledTimes(3);
  });
});
