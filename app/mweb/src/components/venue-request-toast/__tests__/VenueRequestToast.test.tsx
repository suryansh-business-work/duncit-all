import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VENUE_REQUESTS_MIN_GAP_MS, venueRequestsChanged } from '@duncit/utils';

import VenueRequestToast from '..';

const h = vi.hoisted(() => ({ me: undefined as { roles: string[] } | undefined, query: vi.fn(), warn: vi.fn(), resize: [] as (() => void)[] }));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));
vi.mock('../../../apollo', () => ({ apolloClient: { query: h.query, mutate: vi.fn() } }));
vi.mock('@duncit/logs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, warn: h.warn } } };
});
vi.mock('../../../utils/dateFormat', () => ({ useDateFormat: () => ({ formatDateTime: () => '5 Jan, 6 PM' }) }));

class Observer {
  constructor(callback: () => void) {
    h.resize.push(callback);
  }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

const row = (slot_id: string, over: object = {}) => ({
  slot_id,
  venue_id: `venue-${slot_id}`,
  venue_name: `Venue ${slot_id}`,
  pod_id: `pod-${slot_id}`,
  pod_title: `Pod ${slot_id}`,
  start_at: '2027-01-05T12:30:00.000Z',
  offer: { status: 'SENT' },
  auto_cancel_in_seconds: 7200,
  ...over,
});
const answer = (...rows: object[]) => h.query.mockResolvedValue({ data: { venueSlotRequests: rows } });

function Where() {
  const { pathname, search } = useLocation();
  // Not an <output>: that is a status region too, and the card has its own.
  return <span data-testid="where">{pathname + search}</span>;
}
const mount = async (path = '/') => {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <VenueRequestToast />
      <Where />
    </MemoryRouter>,
  );
  await act(async () => vi.advanceTimersByTimeAsync(0));
  return view;
};
const card = () => screen.queryByTestId('venue-request-toast');
const main = () => screen.getByRole('button', { name: /View details/ });
const room = () => document.documentElement.style.getPropertyValue('--duncit-venue-toast-room');
const listVar = () => document.documentElement.style.getPropertyValue('--duncit-venue-toast-list');

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', Observer);
  h.me = { roles: ['VENUE_OWNER'] };
  h.query.mockReset();
  h.warn.mockReset();
  h.resize.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('VenueRequestToast', () => {
  it('reads nothing for someone who owns no venue', async () => {
    h.me = { roles: ['USER'] };
    await mount();
    expect(h.query).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it.each(['/venues/event-requests', '/venues/slot-requests/'])('stays off %s, which lists the requests itself', async (path) => {
    await mount(path);
    expect(h.query).not.toHaveBeenCalled();
    expect(card()).not.toBeInTheDocument();
  });

  it('keeps an empty status region and no card while nothing waits', async () => {
    answer();
    await mount();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(card()).not.toBeInTheDocument();
  });

  it('shows one request with its countdown, no way to close it, and opens its venue chat', async () => {
    answer(row('a'));
    const { unmount } = await mount();
    expect(screen.getByRole('status')).toHaveTextContent('A new booking request has come');
    expect(card()).toHaveTextContent('Venue a · Pod a');
    expect(card()).toHaveTextContent('Auto-cancels when the time ends');
    expect(screen.getByRole('timer')).toHaveTextContent('2:00:00');
    expect(screen.getByRole('timer')).not.toHaveAttribute('data-urgent');
    expect(screen.queryByRole('button', { name: /close/i })).not.toBeInTheDocument();
    expect(main()).not.toHaveAttribute('aria-expanded');
    expect(room()).toBe('8px');
    act(() => h.resize.forEach((run) => run()));

    fireEvent.keyDown(main(), { key: 'Escape' });
    expect(card()).toBeInTheDocument();
    fireEvent.click(main());
    expect(screen.getByTestId('where')).toHaveTextContent('/venue-chat/pod-a');
    unmount();
    expect(room()).toBe('');
  });

  it('opens the requests page for a request from before offers', async () => {
    answer(row('a', { offer: null, auto_cancel_in_seconds: null }));
    await mount();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    fireEvent.click(main());
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/event-requests?venue=venue-a');
    expect(card()).not.toBeInTheDocument();
  });

  it('counts several, lists them by urgency with a timer each, and closes the list on a pick or Escape', async () => {
    answer(row('a'), row('b', { auto_cancel_in_seconds: 90 }), row('c', { offer: { status: 'COUNTERED' } }));
    await mount();
    expect(screen.getByRole('status')).toHaveTextContent('2 new booking requests');
    expect(card()).toHaveTextContent('Venue b, Venue a');
    expect(screen.getByRole('timer')).toHaveTextContent('0:01:30');
    expect(screen.getByRole('timer')).toHaveAttribute('data-urgent', 'true');

    // The open list's rows are buttons named "View details of…" too, so hold on to the header's own.
    const head = main();
    fireEvent.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('timer')).toHaveLength(3);
    expect(listVar()).not.toBe('');
    fireEvent.keyDown(head, { key: 'Tab' });
    fireEvent.keyDown(head, { key: 'Escape' });
    expect(screen.queryByRole('list', { name: 'Waiting booking requests' })).not.toBeInTheDocument();
    expect(listVar()).toBe('');

    fireEvent.click(head);
    fireEvent.click(screen.getByRole('button', { name: 'View details of Pod a at Venue a' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venue-chat/pod-a');
    expect(screen.queryByRole('list', { name: 'Waiting booking requests' })).not.toBeInTheDocument();
  });

  it('treats an answer with no data as nothing waiting', async () => {
    h.query.mockResolvedValue({ data: undefined });
    await mount();
    expect(h.query).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(card()).not.toBeInTheDocument();
    expect(h.warn).not.toHaveBeenCalled();
  });

  it('drops the count once a request is answered, and goes when none are left', async () => {
    answer(row('a'), row('b'));
    await mount();
    answer(row('b'));
    await act(async () => {
      venueRequestsChanged();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('status')).toHaveTextContent('A new booking request has come');
    answer();
    await act(async () => {
      venueRequestsChanged();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(card()).not.toBeInTheDocument();
    expect(room()).toBe('');
  });

  it('re-reads on return to a visible page, and logs a failed read', async () => {
    answer();
    await mount();
    await act(async () => vi.advanceTimersByTimeAsync(VENUE_REQUESTS_MIN_GAP_MS));
    h.query.mockRejectedValue(new Error('offline'));
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      globalThis.dispatchEvent(new Event('focus'));
    });
    expect(h.query).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(h.query).toHaveBeenCalledTimes(2);
    expect(h.warn).toHaveBeenCalledWith('venueRequestToast', 'load', { error: expect.any(Error) });
    visibility.mockRestore();
  });
});
