/**
 * Loyalty > Physical Gift Cards > All Cards, Batches and History — the three
 * lists, their cells (masked passcodes, status and event chips, coin counts)
 * and where a row leads.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { fallbackT } from '@duncit/shell';
import { PhysicalBatchesPage, PhysicalCardsPage, PhysicalHistoryPage } from '../../src/pages/gift-cards/physical';
import {
  EVENT_COLORS,
  eventOptions,
  formatCoins,
  physicalStatusOptions,
} from '../../src/pages/gift-cards/physical/labels';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import { makePhysicalBatch, makePhysicalCard, makePhysicalEvent } from '../mocks/physical.mock';

beforeEach(() => {
  resetTableControls();
  resetUserContext();
});

const cell = (index: number, field: string) =>
  within(screen.getAllByTestId('table-row')[index]).getByTestId(`cell-${field}`);

const routes = (
  <>
    <Route path="/gift-cards/physical/cards/:id" element={<div data-testid="at-card">card page</div>} />
    <Route path="/gift-cards/physical/batches/:id" element={<div data-testid="at-batch">batch page</div>} />
  </>
);

describe('physical labels', () => {
  it('offers only the statuses the server stores, and every event type', () => {
    expect(physicalStatusOptions(fallbackT).map((o) => o.label)).toEqual(['Active', 'Redeemed', 'Cancelled']);
    expect(eventOptions(fallbackT)).toEqual([
      { value: 'GENERATED', label: 'Generated' },
      { value: 'REDEEMED', label: 'Redeemed' },
      { value: 'VOIDED', label: 'Cancelled' },
      { value: 'REDEEM_FAILED', label: 'Wrong number or passcode' },
      { value: 'PASSCODE_VIEWED', label: 'Passcode viewed' },
      { value: 'PASSCODES_EXPORTED', label: 'Print file downloaded' },
    ]);
    expect(EVENT_COLORS.REDEEM_FAILED).toBe('warning');
  });

  it('reads coins as a grouped count with no currency symbol', () => {
    expect(formatCoins(600000)).toBe('6,00,000');
    expect(formatCoins(0)).toBe('0');
  });
});

describe('PhysicalCardsPage', () => {
  it('lists each card with its masked passcode, coins, status and people, and opens one', async () => {
    userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
    tableControls.rows = [
      makePhysicalCard(),
      makePhysicalCard({
        id: 'pc-2',
        card_number: '481203958',
        passcode_last4: '0077',
        coins: 1500,
        status: 'REDEEMED',
        assigned_user_id: null,
        assigned_user_name: '',
        assigned_user_email: '',
        redeemed_by_user_id: 'u-2',
        redeemer_name: 'Ravi Kumar',
        redeemer_email: 'ravi@duncit.com',
        redeemed_at: '2026-10-05T10:00:00.000Z',
        batch_label: '',
      }),
    ];
    renderWithProviders(<PhysicalCardsPage />, { path: '/', extra: routes });

    expect(await screen.findByRole('heading', { name: 'Physical Gift Cards — All Cards' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    expect(screen.getByRole('link', { name: 'Generate cards' })).toHaveAttribute('href', '/gift-cards/physical/generate');
    expect(cell(0, 'card_number')).toHaveTextContent('481203957');
    expect(cell(0, 'passcode_last4')).toHaveTextContent('XXXX-XXXX-XXXX-4821');
    expect(cell(0, 'coins')).toHaveTextContent('500');
    expect(cell(0, 'status')).toHaveTextContent('Active');
    expect(cell(0, 'assigned_user_name')).toHaveTextContent('Asha Raoasha@duncit.com');
    expect(cell(0, 'batch_label')).toHaveTextContent('Diwali 2026');
    expect(cell(1, 'coins')).toHaveTextContent('1,500');
    expect(cell(1, 'status')).toHaveTextContent('Redeemed');
    expect(cell(1, 'assigned_user_name')).toHaveTextContent('——');
    expect(cell(1, 'redeemer_name')).toHaveTextContent('Ravi Kumarravi@duncit.com');
    expect(cell(1, 'batch_label')).toHaveTextContent('—');

    fireEvent.click(screen.getAllByTestId('row-open')[1]);
    expect(await screen.findByTestId('at-card')).toBeInTheDocument();
  });

  it('hides the generate button from a reading seat and says so when nothing is printed', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<PhysicalCardsPage />);
    expect(await screen.findByText('No physical cards yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Generate cards' })).not.toBeInTheDocument();
  });
});

describe('PhysicalBatchesPage', () => {
  it('lists each run with its totals, mode and progress, and opens it', async () => {
    tableControls.rows = [
      makePhysicalBatch(),
      makePhysicalBatch({ id: 'pb-2', label: 'VIP members', assigned: true, quantity: 40, coins: 2000, total_coins: 80000, redeemed_count: 0, voided_count: 0 }),
    ];
    renderWithProviders(<PhysicalBatchesPage />, { path: '/', extra: routes });

    expect(await screen.findByRole('heading', { name: 'Physical Gift Cards — Batches' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    expect(cell(0, 'label')).toHaveTextContent('Diwali 2026');
    expect(cell(0, 'quantity')).toHaveTextContent('1,200');
    expect(cell(0, 'total_coins')).toHaveTextContent('6,00,000');
    expect(cell(0, 'assigned')).toHaveTextContent('Bulk');
    expect(cell(0, 'redeemed_count')).toHaveTextContent('300 / 1,200');
    expect(cell(0, 'voided_count')).toHaveTextContent('4');
    expect(cell(0, 'created_by_name')).toHaveTextContent('Neha Opsneha@duncit.com');
    expect(cell(1, 'assigned')).toHaveTextContent('Members');
    expect(cell(1, 'coins')).toHaveTextContent('2,000');

    fireEvent.click(screen.getAllByTestId('row-open')[0]);
    expect(await screen.findByTestId('at-batch')).toBeInTheDocument();
  });
});

describe('PhysicalHistoryPage', () => {
  const rows = [
    makePhysicalEvent({ id: 'e-1', type: 'REDEEM_FAILED', note: 'wrong passcode' }),
    makePhysicalEvent({ id: 'e-2', type: 'PASSCODES_EXPORTED', card_id: null, card_number: '', batch_label: '' }),
    makePhysicalEvent({ id: 'e-3', type: 'MIGRATED', card_id: null, batch_id: null, card_number: '' }),
  ];

  it('shows every event with a readable label, falling back to the raw type', async () => {
    tableControls.rows = rows;
    renderWithProviders(<PhysicalHistoryPage />);
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(3));
    expect(cell(0, 'type')).toHaveTextContent('Wrong number or passcode');
    expect(cell(0, 'card_number')).toHaveTextContent('481203957');
    expect(cell(0, 'note')).toHaveTextContent('wrong passcode');
    expect(cell(0, 'actor_name')).toHaveTextContent('Neha Opsneha@duncit.com');
    expect(cell(1, 'type')).toHaveTextContent('Print file downloaded');
    expect(cell(1, 'card_number')).toHaveTextContent('—');
    expect(cell(1, 'batch_label')).toHaveTextContent('—');
    expect(cell(1, 'note')).toHaveTextContent('—');
    expect(cell(2, 'type')).toHaveTextContent('MIGRATED');
  });

  it('opens the card a row is about, else its batch', async () => {
    tableControls.rows = rows;
    renderWithProviders(<PhysicalHistoryPage />, { path: '/', extra: routes });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(3));
    fireEvent.click(screen.getAllByTestId('row-open')[1]);
    expect(await screen.findByTestId('at-batch')).toBeInTheDocument();
  });

  it('goes to the card for a card event', async () => {
    tableControls.rows = rows;
    renderWithProviders(<PhysicalHistoryPage />, { path: '/', extra: routes });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(3));
    fireEvent.click(screen.getAllByTestId('row-open')[0]);
    expect(await screen.findByTestId('at-card')).toBeInTheDocument();
  });

  it('stays put for an event tied to neither a card nor a batch', async () => {
    tableControls.rows = rows;
    renderWithProviders(<PhysicalHistoryPage />, { path: '/', extra: routes });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(3));
    fireEvent.click(screen.getAllByTestId('row-open')[2]);
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(screen.queryByTestId('at-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('at-batch')).not.toBeInTheDocument();
  });
});
