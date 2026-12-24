import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LANGUAGE_STORAGE_KEY, readLearningLanguage, useLearningLanguage } from '../../../src/lib/useLearningLanguage';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useLearningLanguage', () => {
  it('starts in English and remembers a change for the next visit', () => {
    const { result, unmount } = renderHook(() => useLearningLanguage());
    expect(result.current[0]).toBe('en');

    act(() => result.current[1]('hi'));

    expect(result.current[0]).toBe('hi');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('hi');
    unmount();
    expect(renderHook(() => useLearningLanguage()).result.current[0]).toBe('hi');
  });

  it('still applies the choice for this visit when storage refuses to save it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { result } = renderHook(() => useLearningLanguage());

    act(() => result.current[1]('hi'));

    expect(result.current[0]).toBe('hi');
  });

  it('answers English when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readLearningLanguage()).toBe('en');
  });
});
