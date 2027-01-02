import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveTicketBody from '../LiveTicketBody';
import { LIVE_TICKET_POLL_MS } from '../useLiveTicket';
import { lastLocation, livePod, renderLive, setHidden, settle, statusMock, ticket, ticketMock } from './fixtures';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

const open = (mocks: Parameters<typeof renderLive>[1], pod = livePod()) =>
  renderLive(<LiveTicketBody pod={pod} />, mocks);

describe('LiveTicketBody', () => {
  it('shows the QR, the code, the way there and the note about their name', async () => {
    open([ticketMock(ticket())]);
    expect(screen.getByTestId('live-ticket-loading')).toBeInTheDocument();
    await settle();

    expect(screen.getByRole('img', { name: 'Ticket QR code DUN-0001' })).toHaveAttribute('src', 'data:image/png;base64,qr');
    expect(screen.getByText('DUN-0001')).toBeInTheDocument();
    const directions = screen.getByTestId('live-directions').getAttribute('href') ?? '';
    expect(decodeURIComponent(directions)).toContain('Court House, 12 MG Road');
    expect(screen.getByTestId('live-name-note')).toHaveTextContent('can see your name');
    expect(screen.getByTestId('live-support')).toHaveTextContent('Need help?');
    expect(screen.getByTestId('live-directions')).toHaveTextContent('Directions');

    fireEvent.click(screen.getByTestId('live-history'));
    expect(lastLocation).toBe('/pod-history/pm-1');
  });

  it('watches the ticket and turns to checked in once the door has scanned it', async () => {
    open([ticketMock(ticket()), statusMock('VALID'), statusMock('CHECKED_IN')]);
    await settle();
    await settle();
    expect(screen.getByTestId('live-ticket-qr')).toBeInTheDocument();

    await settle(LIVE_TICKET_POLL_MS);
    await settle();

    expect(screen.getByTestId('live-ticket-checked-in')).toHaveTextContent('You are checked in');
    expect(screen.queryByTestId('live-ticket-qr')).not.toBeInTheDocument();
  });

  it('does not ask while the tab is out of sight', async () => {
    setHidden(true);
    open([ticketMock(ticket()), statusMock('VALID'), statusMock('CHECKED_IN')]);
    await settle();
    await settle();

    await settle(LIVE_TICKET_POLL_MS * 2);

    expect(screen.getByTestId('live-ticket-qr')).toBeInTheDocument();
  });

  it('says so when the ticket cannot be read, and reads it again on Retry', async () => {
    const failure = ticketMock(null, { result: undefined, error: new Error('offline') });
    open([failure, failure, ticketMock(ticket())]);
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('Your ticket could not be loaded.');

    fireEvent.click(screen.getByTestId('live-ticket-retry'));
    await settle();
    await settle();
    expect(screen.getByTestId('live-ticket-failed')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-ticket-retry'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByTestId('live-ticket-qr')).toBeInTheDocument();
  });

  it('says there is no ticket, and still offers the history', async () => {
    open([ticketMock(null)], livePod({ venue_name: '' }));
    await settle();

    expect(screen.getByTestId('live-ticket-none')).toBeInTheDocument();
    expect(screen.queryByTestId('live-directions')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-history'));
    expect(lastLocation).toBe('/pod-history');
  });
});
