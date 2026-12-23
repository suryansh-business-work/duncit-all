import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadSearchSettings, saveSearchSettings } from '../src/persistence';
import {
  DEFAULT_SEARCH_SETTINGS,
  SEARCH_DEBOUNCE_DEFAULT_MS,
  SEARCH_DEBOUNCE_MAX_MS,
  SEARCH_DEBOUNCE_MIN_MS,
  clampSearchDebounce,
  normaliseSearchSettings,
} from '../src/search/searchSettings';
import { useTablePrefs } from '../src/useTablePrefs';

describe('clampSearchDebounce', () => {
  it('keeps a delay inside the range as whole milliseconds', () => {
    expect(clampSearchDebounce(1000)).toBe(1000);
    expect(clampSearchDebounce(1234.6)).toBe(1235);
  });

  it('holds a delay to the minimum and the maximum', () => {
    expect(clampSearchDebounce(0)).toBe(SEARCH_DEBOUNCE_MIN_MS);
    expect(clampSearchDebounce(-50)).toBe(SEARCH_DEBOUNCE_MIN_MS);
    expect(clampSearchDebounce(60_000)).toBe(SEARCH_DEBOUNCE_MAX_MS);
  });

  it('falls back to the default for anything that is not a finite number', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, '800', null, undefined, {}]) {
      expect(clampSearchDebounce(bad)).toBe(SEARCH_DEBOUNCE_DEFAULT_MS);
    }
  });
});

describe('normaliseSearchSettings', () => {
  it('keeps each field that has the right shape', () => {
    expect(normaliseSearchSettings({ debounceMs: 1500, submitOnly: true, ai: true })).toEqual({ debounceMs: 1500, submitOnly: true, ai: true });
  });

  it('defaults each field that does not, and reads anything that is not an object as the defaults', () => {
    expect(normaliseSearchSettings({ debounceMs: 'x', submitOnly: 'yes', ai: 1 })).toEqual(DEFAULT_SEARCH_SETTINGS);
    for (const bad of [null, undefined, 'text', 7, [1, 2]]) {
      expect(normaliseSearchSettings(bad)).toEqual(DEFAULT_SEARCH_SETTINGS);
    }
  });
});

describe('search settings persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('round-trips per table, and another table keeps the defaults', () => {
    saveSearchSettings('t1', { debounceMs: 1200, submitOnly: true, ai: false });
    expect(loadSearchSettings('t1')).toEqual({ debounceMs: 1200, submitOnly: true, ai: false });
    expect(loadSearchSettings('t2')).toEqual(DEFAULT_SEARCH_SETTINGS);
  });

  it('reads corrupt storage as the defaults', () => {
    window.localStorage.setItem('duncit-table-search:t1', '{not json');
    expect(loadSearchSettings('t1')).toEqual(DEFAULT_SEARCH_SETTINGS);
  });

  it('cleans a saved delay that is out of range', () => {
    window.localStorage.setItem('duncit-table-search:t1', JSON.stringify({ debounceMs: 99_999 }));
    expect(loadSearchSettings('t1').debounceMs).toBe(SEARCH_DEBOUNCE_MAX_MS);
  });
});

describe('useTablePrefs search settings', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts from what was saved and saves every change, leaving the other settings alone', () => {
    saveSearchSettings('t1', { debounceMs: 1000, submitOnly: false, ai: true });
    const { result } = renderHook(() => useTablePrefs('t1'));
    expect(result.current.search).toEqual({ debounceMs: 1000, submitOnly: false, ai: true });

    act(() => result.current.updateSearch({ submitOnly: true }));
    expect(result.current.search).toEqual({ debounceMs: 1000, submitOnly: true, ai: true });
    expect(loadSearchSettings('t1')).toEqual({ debounceMs: 1000, submitOnly: true, ai: true });
  });

  it('cleans a delay that is changed to something out of range', () => {
    const { result } = renderHook(() => useTablePrefs('t1'));
    act(() => result.current.updateSearch({ debounceMs: 5 }));
    expect(result.current.search.debounceMs).toBe(SEARCH_DEBOUNCE_MIN_MS);
  });
});
