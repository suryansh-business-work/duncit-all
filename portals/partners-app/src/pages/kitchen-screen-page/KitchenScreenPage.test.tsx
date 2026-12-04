/**
 * A venue's staff order screen link (/kitchen/:venueId/:role) as the person at
 * the kitchen TV meets it: a link that is not valid, a role with no login yet,
 * and the sign-in with the e-mail and password the owner set.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { boardAnswer, NOW, openScreen, screenAnswer, storedSession, VENUE } from '../../__tests__/kitchen-fixtures';
import { SIGN_IN_VENUE_KITCHEN } from './kitchen.documents';

const signInRequest = (password: string) => ({
  query: SIGN_IN_VENUE_KITCHEN,
  variables: { input: { venue_id: VENUE, role: 'CHEF', email: 'chef@cafe.in', password } },
});

const fillAndSubmit = (email: string, password: string) => {
  fireEvent.change(screen.getByTestId('kitchen-sign-in-email'), { target: { value: email } });
  fireEvent.change(screen.getByTestId('kitchen-sign-in-password'), { target: { value: password } });
  fireEvent.click(screen.getByTestId('kitchen-sign-in-submit'));
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the screen link', () => {
  it('says the link is not valid for a role there is no screen for', () => {
    openScreen('waiter', []);
    expect(screen.getByTestId('kitchen-not-found').textContent).toMatch(/not valid/i);
  });

  it('says so when the venue does not exist', async () => {
    openScreen('chef', [screenAnswer('CHEF', null)]);
    expect(await screen.findByTestId('kitchen-not-found')).toBeTruthy();
    expect(screen.queryByTestId('kitchen-sign-in-form')).toBeNull();
  });

  it('tells the person to ask the owner when the role has no login yet', async () => {
    openScreen('chef', [screenAnswer('CHEF', { ready: false })]);
    expect((await screen.findByTestId('kitchen-not-ready')).textContent).toMatch(/Order screens/);
    expect(screen.queryByTestId('kitchen-sign-in-form')).toBeNull();
  });
});

describe('signing in', () => {
  it('opens the board with the right e-mail and password and remembers the screen on this device', async () => {
    const signIn = vi.fn(() => ({
      data: {
        signInVenueKitchen: { __typename: 'VenueKitchenSession', session: 'S1', expires_at: NOW, venue_name: 'Cafe Uno', role: 'CHEF' },
      },
    }));
    openScreen('chef', [screenAnswer('CHEF', { ready: true }), { request: signInRequest('tandoor-42'), result: signIn }, boardAnswer('S1', 'CHEF')]);

    expect(await screen.findByRole('heading', { name: 'Cafe Uno' })).toBeTruthy();
    fillAndSubmit('chef@cafe.in', 'tandoor-42');

    expect(await screen.findByTestId('kitchen-board')).toBeTruthy();
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(storedSession('CHEF')).toBe('S1');
    const card = screen.getByTestId('kitchen-order-o1');
    expect(within(card).getByText('Table T4')).toBeTruthy();
    expect(within(card).getByText('2 × Paneer Tikka')).toBeTruthy();
    expect(within(card).getByTestId('kitchen-order-o1-advance').textContent).toBe('Accept');
  });

  it('refuses an empty form before asking the server', async () => {
    openScreen('chef', [screenAnswer('CHEF', { ready: true })]);
    await screen.findByTestId('kitchen-sign-in-form');
    fireEvent.click(screen.getByTestId('kitchen-sign-in-submit'));
    expect(await screen.findAllByText(/required/i)).not.toHaveLength(0);
    expect(screen.queryByTestId('kitchen-board')).toBeNull();
  });

  it('keeps the form and says why when the password is wrong', async () => {
    const refused = new GraphQLError('That e-mail or password is not right', { extensions: { code: 'KITCHEN_SIGN_IN_REFUSED' } });
    openScreen('chef', [screenAnswer('CHEF', { ready: true }), { request: signInRequest('wrong-pass'), result: { errors: [refused] } }]);
    await screen.findByTestId('kitchen-sign-in-form');
    fillAndSubmit('chef@cafe.in', 'wrong-pass');

    expect((await screen.findByTestId('kitchen-sign-in-error')).textContent).toMatch('That e-mail or password is not right');
    expect(storedSession('CHEF')).toBeNull();
  });

  it('shows and hides the password on request', async () => {
    openScreen('chef', [screenAnswer('CHEF', { ready: true })]);
    const password = await screen.findByTestId('kitchen-sign-in-password');
    expect(password.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByTestId('kitchen-sign-in-toggle-password'));
    expect(password.getAttribute('type')).toBe('text');
  });
});
