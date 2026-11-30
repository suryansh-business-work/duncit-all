/**
 * What a visit is told apart by: a short link, or a campaign's push.
 *
 * The push is the new one. Its address names the campaign, the campaign is told
 * once the person is signed in, and the address then goes back to what it is
 * for — with everything else on it left exactly as it was. A visit nobody sent
 * reports nothing and is never moved.
 */
import { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ report: vi.fn(), kept: vi.fn(), journey: vi.fn() }));
vi.mock('../../lib/app-campaign', async (orig) => ({
  ...(await orig<object>()),
  reportAppCampaign: h.report,
  reportKeptClicks: h.kept,
}));
vi.mock('../useShortLinkJourney', () => ({ useShortLinkJourney: h.journey }));

import { useArrivals } from '../useArrivals';

type Entry = string | { pathname: string; search?: string; hash?: string; state?: unknown };

/** The hook under a router, signed in or out, with where the visit now is. */
const arrive = (entry: Entry, { isAuthed = true, strict = false } = {}) =>
  renderHook(
    ({ signedIn }) => {
      useArrivals(signedIn);
      return { at: useLocation(), go: useNavigate() };
    },
    {
      initialProps: { signedIn: isAuthed },
      wrapper: ({ children }: { children: ReactNode }) => {
        const router = <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
        return strict ? <StrictMode>{router}</StrictMode> : router;
      },
    }
  );

const CLICKED = { channel: 'NOTIFICATION', campaignId: 'c1', kind: 'CLICKED' };

beforeEach(() => {
  vi.clearAllMocks();
  h.report.mockResolvedValue(true);
  h.kept.mockResolvedValue(undefined);
});

describe('useArrivals', () => {
  it('follows a short link as it always did', () => {
    const { rerender } = arrive('/pods', { isAuthed: false });
    expect(h.journey).toHaveBeenLastCalledWith(false);
    rerender({ signedIn: true });
    expect(h.journey).toHaveBeenLastCalledWith(true);
  });

  it('tells the campaign its push was followed, and puts the address back', () => {
    const { result } = arrive({ pathname: '/club/runners', search: '?dcn=c1&tab=pods', hash: '#top', state: { from: 'push' } });
    expect(h.report.mock.calls).toEqual([[CLICKED]]);
    expect(result.current.at).toMatchObject({ pathname: '/club/runners', search: '?tab=pods', hash: '#top', state: { from: 'push' } });
  });

  it('reports nothing, and moves nobody, when no campaign brought them', () => {
    const { result } = arrive('/club/runners?tab=pods');
    expect(h.report).not.toHaveBeenCalled();
    expect(result.current.at).toMatchObject({ pathname: '/club/runners', search: '?tab=pods' });
  });

  it('waits for somebody signed out, keeping the address they came to', () => {
    const { result, rerender } = arrive('/pods?dcn=c1', { isAuthed: false });
    expect(h.report).not.toHaveBeenCalled();
    expect(h.kept).not.toHaveBeenCalled();
    expect(result.current.at.search).toBe('?dcn=c1');
    rerender({ signedIn: true });
    expect(h.report.mock.calls).toEqual([[CLICKED]]);
    expect(h.kept).toHaveBeenCalledTimes(1);
    expect(result.current.at.search).toBe('');
  });

  it('tells one arrival once, even when its effect runs twice', () => {
    arrive('/pods?dcn=c1', { strict: true });
    expect(h.report).toHaveBeenCalledTimes(1);
  });

  it('tells the next push too, to the same page', async () => {
    const { result } = arrive('/pods?dcn=c1');
    await act(async () => result.current.go('/pods?dcn=c2'));
    expect(h.report.mock.calls.map(([event]) => event.campaignId)).toEqual(['c1', 'c2']);
    expect(result.current.at.search).toBe('');
  });

  it('tells what left the app once, whatever page they open', async () => {
    const { result } = arrive('/pods');
    await act(async () => result.current.go('/earn'));
    expect(h.kept).toHaveBeenCalledTimes(1);
  });
});
