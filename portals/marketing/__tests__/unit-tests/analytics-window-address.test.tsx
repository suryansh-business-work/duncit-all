import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { useAnalyticsWindow } from '../../src/pages/analytics-shared/useAnalyticsWindow';

/**
 * The window follows the address one commit later and keeps its identity while
 * only another part of the address changes, so a query reading it is not asked
 * again for a window it already has (campaign-dashboard.test.tsx shows the loop).
 */
const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/a?from=2026-10-01&to=2026-10-02&tab=one']}>{children}</MemoryRouter>;
const useBoth = () => ({ range: useAnalyticsWindow(new Date('2026-10-10T12:00:00')), params: useSearchParams() });

describe('useAnalyticsWindow', () => {
  it('reads the window the address names', () => {
    const { result } = renderHook(useBoth, { wrapper });
    expect(result.current.range.input).toEqual({ from: '2026-10-01', to: '2026-10-02', platforms: [] });
    expect(result.current.range.preset).toBeNull();
  });

  it('keeps the same window object when only another part of the address changes', () => {
    const { result } = renderHook(useBoth, { wrapper });
    const before = result.current.range.input;
    act(() => result.current.params[1]((params) => { params.set('tab', 'two'); return params; }));
    expect(result.current.params[0].get('tab')).toBe('two');
    expect(result.current.range.input).toBe(before);
  });

  it('follows a new window, its preset and its networks once the address has moved, keeping the rest of the address', () => {
    const { result } = renderHook(useBoth, { wrapper });
    act(() => result.current.range.choosePreset(7));
    expect(result.current.range.input).toEqual({ from: '2026-10-04', to: '2026-10-10', platforms: [] });
    expect(result.current.range.preset).toBe(7);
    act(() => result.current.range.choosePlatforms(['INSTAGRAM']));
    expect(result.current.range.input).toEqual({ from: '2026-10-04', to: '2026-10-10', platforms: ['INSTAGRAM'] });
    act(() => result.current.range.chooseRange('2026-10-06', '2026-10-08'));
    expect(result.current.range.input).toEqual({ from: '2026-10-06', to: '2026-10-08', platforms: ['INSTAGRAM'] });
    expect(result.current.params[0].get('tab')).toBe('one');
  });
});
