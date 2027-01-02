import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { KITCHEN_BOARD_POLL_MS, VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartKitchen, type VenueSmartKitchenProps } from '../../src/kitchen';
import { m, mountSmart, q, sentAs, serverError, VENUE_ID } from '../pos/posFixtures';
import { testLogger } from '../pos/render';
import type { ScriptedAnswer, ScriptedResult, SentOperation } from '../pos/scriptedLink';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const card = (over: Record<string, unknown> = {}) => ({
  id: 'k-1',
  source: 'POS',
  title: 'K-7',
  order_type: 'DINE_IN',
  table_label: 'T4',
  station: 'KITCHEN',
  status: 'NEW',
  age_seconds: 125,
  movable: true,
  note: null,
  lines: [{ name: 'Masala chai', size: 'Large', modifiers: ['Less sugar'], note: 'Hot', qty: 2 }],
  ...over,
});

const bar = card({ id: 'k-2', title: 'K-8', station: 'BAR', status: 'PREPARING', age_seconds: 700, lines: [{ name: 'Cold coffee', size: null, modifiers: [], note: null, qty: 1 }] });
const guest = card({ id: 'q-1', source: 'QR', title: 'Q-12', station: null, table_label: null, movable: false, age_seconds: 1300 });
const ready = card({ id: 'k-3', title: 'K-9', status: 'READY' });
const served = card({ id: 'q-2', source: 'QR', title: 'Q-11', station: null, status: 'SERVED', movable: false });

const board = (cards = [card(), bar, guest, ready, served], oldest: number | null = 1300) =>
  q({ venueOrdersBoard: { cards, counts: { active: 3, ready: 1, served: 1 }, oldest_active_seconds: oldest } });

function mountBoard(answers: Record<string, ScriptedAnswer>, props: Partial<VenueSmartKitchenProps> = {}, flags: VenueSmartFlagKey[] = [VENUE_SMART_FLAGS.KITCHEN_ORDERS]) {
  const sent: SentOperation[] = [];
  const logger = testLogger();
  mountSmart(<VenueSmartKitchen venueId={VENUE_ID} logger={logger} onNavigate={vi.fn()} {...props} />, { answers, flags, sent });
  return { sent, logger };
}

describe('Kitchen board', () => {
  it('stays switched off, asking the server nothing, while kitchen orders are off', async () => {
    const { sent } = mountBoard({ WebKitchenBoard: board() }, {}, [VENUE_SMART_FLAGS.POS]);
    expect(await screen.findByTestId('venue-smart-kitchen-off')).toBeTruthy();
    expect(sentAs(sent, 'WebKitchenBoard')).toHaveLength(0);
  });

  it('shows the cooking tickets with their wait, place, source and dishes, and the oldest wait', async () => {
    mountBoard({ WebKitchenBoard: board() });
    const ticket = await screen.findByTestId('kitchen-card-k-1');
    expect(screen.getByTestId('kitchen-tab-active').textContent).toBe('Cooking (3)');
    expect(screen.getByTestId('kitchen-tab-ready').textContent).toBe('Ready (1)');
    expect(screen.getByTestId('kitchen-tab-served').textContent).toBe('Served today (1)');
    expect(screen.getByTestId('kitchen-oldest').textContent).toBe('Oldest waiting: 21 min');
    expect(within(ticket).getByRole('heading', { name: 'K-7' })).toBeTruthy();
    expect(within(ticket).getByText('2 min')).toBeTruthy();
    expect(within(ticket).getByText('Table T4 · Counter ticket · New')).toBeTruthy();
    expect(within(ticket).getByText('2 × Masala chai')).toBeTruthy();
    expect(within(ticket).getByText('Large · Less sugar · Hot')).toBeTruthy();
    const coffee = screen.getByTestId('kitchen-card-k-2');
    expect(within(coffee).getByText('1 × Cold coffee').closest('li')?.textContent).toBe('1 × Cold coffee');
    expect(within(coffee).getByText('11 min').closest('.MuiChip-root')?.className).toContain('MuiChip-colorWarning');
    const qr = screen.getByTestId('kitchen-card-q-1');
    expect(within(qr).getByText('Takeaway · Guest QR order · New')).toBeTruthy();
    expect(within(qr).getByText('21 min').closest('.MuiChip-root')?.className).toContain('MuiChip-colorError');
    expect(within(qr).getByText('Moves on Food Orders')).toBeTruthy();
    expect(within(within(qr).getByTestId('kitchen-qr-note-q-1')).getByTestId('QrCode2Icon')).toBeTruthy();
    expect(within(qr).queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('kitchen-card-k-3')).toBeNull();
  });

  it('shows the order note on the tickets that have one', async () => {
    mountBoard({ WebKitchenBoard: board([card({ note: 'Serve together' }), bar]) });
    const noted = await screen.findByTestId('kitchen-card-k-1');
    const note = within(noted).getByText('Note: Serve together');
    // The note follows the dishes, under its own sticky-note mark.
    expect(within(noted).getByRole('list').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(noted).getByTestId('StickyNote2Icon')).toBeTruthy();
    expect(within(screen.getByTestId('kitchen-card-k-2')).queryByText(/^Note:/)).toBeNull();
  });

  it('moves a counter ticket one step forward, says so and reads the board again', async () => {
    const { sent } = mountBoard({ WebKitchenBoard: board(), WebKitchenSetKotStatus: m({ setVenueKotStatus: { id: 'k-1', status: 'PREPARING' } }) });
    fireEvent.click(await screen.findByTestId('kitchen-move-k-1'));
    expect(await screen.findByText('Ticket K-7 is now Cooking')).toBeTruthy();
    expect(sentAs(sent, 'WebKitchenSetKotStatus')).toEqual([{ kot_id: 'k-1', status: 'PREPARING' }]);
    await waitFor(() => expect(sentAs(sent, 'WebKitchenBoard').length).toBeGreaterThanOrEqual(2));
  });

  it('says why a move failed and logs only its code', async () => {
    const { logger } = mountBoard({ WebKitchenBoard: board(), WebKitchenSetKotStatus: serverError('POS_CONFLICT', 'Moved already') });
    fireEvent.click(await screen.findByTestId('kitchen-move-k-2'));
    expect(await screen.findByText(/changed on another screen/)).toBeTruthy();
    expect(logger.warn).toHaveBeenCalledWith('venue-smart-kitchen', 'ticket.move', { code: 'POS_CONFLICT' });
  });

  it('filters by station, keeping guest orders under every station', async () => {
    mountBoard({ WebKitchenBoard: board() });
    await screen.findByTestId('kitchen-card-k-1');
    fireEvent.click(screen.getByTestId('kitchen-station-BAR'));
    expect(screen.queryByTestId('kitchen-card-k-1')).toBeNull();
    expect(screen.getByTestId('kitchen-card-k-2')).toBeTruthy();
    expect(screen.getByTestId('kitchen-card-q-1')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kitchen-station-BAR'));
    expect(screen.getByTestId('kitchen-station-BAR').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('kitchen-station-ALL'));
    expect(screen.getByTestId('kitchen-card-k-1')).toBeTruthy();
  });

  it('keeps its own tab without a host one: ready, then served with nothing left to move', async () => {
    mountBoard({ WebKitchenBoard: board() });
    fireEvent.click(await screen.findByTestId('kitchen-tab-ready'));
    expect(within(screen.getByTestId('kitchen-card-k-3')).getByTestId('kitchen-move-k-3').textContent).toBe('Mark Served');
    fireEvent.click(screen.getByTestId('kitchen-tab-served'));
    const done = screen.getByTestId('kitchen-card-q-2');
    expect(within(done).queryByText('Moves on Food Orders')).toBeNull();
    expect(within(done).queryByRole('button')).toBeNull();
  });

  it('opens on the host tab and hands a switch back to the host', async () => {
    const onChange = vi.fn();
    mountBoard({ WebKitchenBoard: board() }, { boardTab: { value: 'ready', onChange } });
    expect(await screen.findByTestId('kitchen-card-k-3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kitchen-tab-served'));
    expect(onChange).toHaveBeenCalledWith('served');
  });

  it('says when a tab is empty and leaves out the oldest wait when nothing waits', async () => {
    mountBoard({ WebKitchenBoard: board([], null) });
    expect(await screen.findByTestId('kitchen-empty')).toBeTruthy();
    expect(screen.queryByTestId('kitchen-oldest')).toBeNull();
  });

  it('shows a failed first read with Try again', async () => {
    let fail = true;
    mountBoard({ WebKitchenBoard: () => (fail ? serverError('INTERNAL', 'Board down') : board()) });
    const alert = await screen.findByTestId('kitchen-error');
    expect(alert.textContent).toContain('Board down');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('kitchen-card-k-1')).toBeTruthy();
  });

  it('reads again on its own, announces a new ticket, and keeps the last board while the network is down', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const answers: ScriptedResult[] = [board([card()]), board([card(), bar]), serverError('INTERNAL', 'Offline')];
    mountBoard({ WebKitchenBoard: () => answers.shift() ?? serverError('INTERNAL', 'Offline') });
    await screen.findByTestId('kitchen-card-k-1');
    expect(screen.getByTestId('kitchen-announcer').textContent).toBe('');
    await act(async () => {
      vi.advanceTimersByTime(KITCHEN_BOARD_POLL_MS);
    });
    expect(await screen.findByTestId('kitchen-card-k-2')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('kitchen-announcer').textContent).toBe('New ticket K-8'));
    await act(async () => {
      vi.advanceTimersByTime(KITCHEN_BOARD_POLL_MS);
    });
    expect(await screen.findByText('Showing the last board. Reconnecting…')).toBeTruthy();
    expect(screen.getByTestId('kitchen-card-k-2')).toBeTruthy();
  });
});
