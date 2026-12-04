/**
 * A signed-in staff order screen: the board each role is allowed, moving an
 * order a step, and every way back to the sign-in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { KITCHEN_SESSION_ENDED } from '@duncit/utils';
import { boardAnswer, openScreen, order, screenAnswer, signedInAs, storedSession } from '../../__tests__/kitchen-fixtures';
import { MOVE_VENUE_KITCHEN_ORDER, VENUE_KITCHEN_BOARD } from './kitchen.documents';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the board each role sees', () => {
  it('is display only on the kitchen TV, with no money and no phone number', async () => {
    signedInAs('KITCHEN', 'TV');
    openScreen('kitchen', [boardAnswer('TV', 'KITCHEN')]);
    const card = await screen.findByTestId('kitchen-order-o1');
    expect(within(card).queryByRole('button')).toBeNull();
    expect(within(card).queryByText(/Total/)).toBeNull();
    expect(within(card).getByText(/No onion/)).toBeTruthy();
  });

  it('gives the owner today’s numbers, money and the guest’s number', async () => {
    signedInAs('OWNER', 'OWN');
    openScreen('owner', [
      boardAnswer('OWN', 'OWNER', {
        orders: [order({ customer_phone: '9876543210', total: 480, status: 'READY' })],
        today: { __typename: 'VenueKitchenToday', orders: 12, served: 9, revenue: 5400, currency_symbol: '₹' },
      }),
    ]);
    const today = await screen.findByTestId('kitchen-today');
    expect(today.textContent).toContain('12');
    expect(today.textContent).toContain('₹5,400.00');
    const card = screen.getByTestId('kitchen-order-o1');
    expect(within(card).getByText('Phone 9876543210')).toBeTruthy();
    expect(within(card).getByText('Total ₹480.00')).toBeTruthy();
    expect(within(card).getByTestId('kitchen-order-o1-advance').textContent).toBe('Mark served');
  });

  it('says when there is nothing to cook', async () => {
    signedInAs('CHEF', 'S1');
    openScreen('chef', [boardAnswer('S1', 'CHEF', { orders: [] })]);
    expect(await screen.findByTestId('kitchen-empty')).toBeTruthy();
  });

  it('moves an order a step forward with the screen’s session', async () => {
    signedInAs('CHEF', 'S1');
    const moved = vi.fn(() => ({ data: { moveVenueKitchenOrder: order({ status: 'ACCEPTED' }) } }));
    openScreen('chef', [
      boardAnswer('S1', 'CHEF'),
      { request: { query: MOVE_VENUE_KITCHEN_ORDER, variables: { session: 'S1', order_id: 'o1', status: 'ACCEPTED' } }, result: moved },
    ]);
    fireEvent.click(await screen.findByTestId('kitchen-order-o1-advance'));
    await waitFor(() => expect(moved).toHaveBeenCalledTimes(1));
  });
});

describe('leaving the board', () => {
  it('goes back to the sign-in with a notice once the owner ends the sign-in', async () => {
    signedInAs('CHEF', 'OLD');
    const ended = new GraphQLError('This screen has been signed out.', { extensions: { code: KITCHEN_SESSION_ENDED } });
    openScreen('chef', [
      { request: { query: VENUE_KITCHEN_BOARD, variables: { session: 'OLD' } }, result: { errors: [ended] } },
      screenAnswer('CHEF', { ready: true }),
    ]);
    expect((await screen.findByTestId('kitchen-signed-out')).textContent).toMatch(/signed out/i);
    expect(storedSession('CHEF')).toBeNull();
    expect(screen.getByTestId('kitchen-sign-in-form')).toBeTruthy();
  });

  it('signs the screen out when asked, forgetting it on this device', async () => {
    signedInAs('MANAGER', 'M1');
    openScreen('manager', [boardAnswer('M1', 'MANAGER'), screenAnswer('MANAGER', { ready: true })]);
    fireEvent.click(await screen.findByTestId('kitchen-sign-out'));
    expect(await screen.findByTestId('kitchen-sign-in-form')).toBeTruthy();
    expect(storedSession('MANAGER')).toBeNull();
    expect(screen.queryByTestId('kitchen-signed-out')).toBeNull();
  });
});
