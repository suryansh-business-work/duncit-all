import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { VenueSmartKitchen } from '../../src/kitchen';
import { asPhone } from '../common/phoneWidth';
import { mountSmart, q, VENUE_ID } from '../pos/posFixtures';
import { testLogger } from '../pos/render';

afterEach(() => vi.unstubAllGlobals());

const ticket = {
  id: 'k-1',
  source: 'POS',
  title: 'K-7',
  order_type: 'DINE_IN',
  table_label: 'T4',
  station: 'KITCHEN',
  status: 'NEW',
  age_seconds: 125,
  movable: true,
  note: 'Serve together',
  lines: [{ name: 'Masala chai', size: null, modifiers: [], note: null, qty: 2 }],
};

describe('Kitchen board on a phone', () => {
  it('shows the step as a pill, the quantity apart from the dish, and the move button', async () => {
    asPhone();
    mountSmart(<VenueSmartKitchen venueId={VENUE_ID} logger={testLogger()} onNavigate={vi.fn()} />, {
      flags: [VENUE_SMART_FLAGS.KITCHEN_ORDERS],
      answers: { WebKitchenBoard: q({ venueOrdersBoard: { cards: [ticket], counts: { active: 1, ready: 0, served: 0 }, oldest_active_seconds: 125 } }) },
    });
    const card = await screen.findByTestId('kitchen-card-k-1');
    expect(within(card).getByTestId('kitchen-step-k-1').textContent).toBe('New');
    expect(within(card).getByText('Table T4 · Counter ticket')).toBeTruthy();
    expect(within(card).getByText('2 min')).toBeTruthy();
    expect(within(card).getByText('2×').parentElement?.textContent).toBe('2×Masala chai');
    expect(within(card).getByText('Note: Serve together')).toBeTruthy();
    expect(within(card).getByTestId('kitchen-move-k-1')).toBeTruthy();
  });
});
