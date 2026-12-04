/**
 * Food Orders › Order screens, as a venue owner works it: a link per role to
 * copy or open, and the e-mail and password each role signs in with.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { GraphQLError } from 'graphql';
import { ConfirmProvider } from '@duncit/dialogs';
import type { VenueKitchenLogin, VenueKitchenRole } from '@duncit/utils';
import VenueKitchenScreens from '../src/kitchen/VenueKitchenScreens';
import { REMOVE_VENUE_KITCHEN_LOGIN, SET_VENUE_KITCHEN_LOGIN, VENUE_KITCHEN_LOGINS } from '../src/documents';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notifySuccess: notify.success,
  notifyError: notify.error,
}));

const VENUE = '64b7f0c2a1e4c9d3f0a1b2c3';
const screenUrl = (path: string) => `https://partners.test${path}`;

const login = (role: VenueKitchenRole, over: Partial<VenueKitchenLogin> = {}) => ({
  __typename: 'VenueKitchenLogin',
  role,
  email: '',
  configured: false,
  last_sign_in_at: null,
  ...over,
});

const ROLES: VenueKitchenRole[] = ['OWNER', 'MANAGER', 'CHEF', 'KITCHEN'];
const chefSet = login('CHEF', { email: 'chef@cafe.in', configured: true, last_sign_in_at: '2026-12-02T10:00:00.000Z' });

const loginsAnswer = (rows: ReturnType<typeof login>[]): MockedResponse => ({
  request: { query: VENUE_KITCHEN_LOGINS, variables: { venue_id: VENUE } },
  result: { data: { venueKitchenLogins: rows } },
});

const fourWithChef = () => ROLES.map((role) => (role === 'CHEF' ? chefSet : login(role)));

const mount = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
      <ThemeProvider theme={createTheme()}>
        <ConfirmProvider>
          <VenueKitchenScreens venueId={VENUE} screenUrl={screenUrl} />
        </ConfirmProvider>
      </ThemeProvider>
    </MockedProvider>,
  );

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('the four role rows', () => {
  it('lists every role with its own Partners console link and whether its login is set', async () => {
    mount([loginsAnswer(fourWithChef())]);
    for (const role of ROLES) {
      const row = await screen.findByTestId(`kitchen-role-${role.toLowerCase()}`);
      expect(within(row).getByTestId(`kitchen-role-${role.toLowerCase()}-link`)).toHaveValue(
        `https://partners.test/kitchen/${VENUE}/${role.toLowerCase()}`,
      );
    }
    expect(screen.getByTestId('kitchen-role-chef-status')).toHaveTextContent('Signs in as chef@cafe.in');
    expect(screen.getByTestId('kitchen-role-owner-status')).toHaveTextContent('No login yet');
    // Only a set login can be removed.
    expect(screen.getByTestId('kitchen-role-chef-remove')).toBeInTheDocument();
    expect(screen.queryByTestId('kitchen-role-owner-remove')).not.toBeInTheDocument();
    expect(screen.getByTestId('kitchen-role-kitchen-open')).toHaveAttribute('href', `https://partners.test/kitchen/${VENUE}/kitchen`);
  });

  it('says when the logins could not be loaded', async () => {
    mount([{ request: { query: VENUE_KITCHEN_LOGINS, variables: { venue_id: VENUE } }, result: { errors: [new GraphQLError('Not your venue')] } }]);
    expect(await screen.findByTestId('venue-kitchen-screens-error')).toHaveTextContent('Not your venue');
  });
});

describe('copying a link', () => {
  it('puts the role’s link on the clipboard and says which one', async () => {
    writeText.mockResolvedValue(undefined);
    mount([loginsAnswer(fourWithChef())]);
    fireEvent.click(await screen.findByTestId('kitchen-role-manager-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`https://partners.test/kitchen/${VENUE}/manager`));
    expect(notify.success).toHaveBeenCalledWith('Manager link copied');
  });

  it('hands the link over in words when the clipboard refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    mount([loginsAnswer(fourWithChef())]);
    fireEvent.click(await screen.findByTestId('kitchen-role-kitchen-copy'));
    await waitFor(() => expect(notify.error).toHaveBeenCalledTimes(1));
    expect(notify.error.mock.calls[0][0]).toContain(`https://partners.test/kitchen/${VENUE}/kitchen`);
  });
});

describe('setting a login', () => {
  const fill = (email: string, password: string, confirm = password) => {
    fireEvent.change(within(screen.getByTestId('kitchen-login-email')).getByRole('textbox'), { target: { value: email } });
    fireEvent.change(screen.getByTestId('kitchen-login-password').querySelector('input') as HTMLInputElement, { target: { value: password } });
    fireEvent.change(screen.getByTestId('kitchen-login-confirm').querySelector('input') as HTMLInputElement, { target: { value: confirm } });
    fireEvent.click(screen.getByTestId('kitchen-login-save'));
  };

  it('saves the role’s e-mail and password, says screens were signed out, and reloads the list', async () => {
    const saved = vi.fn(() => ({ data: { setVenueKitchenLogin: login('KITCHEN', { email: 'tv@cafe.in', configured: true }) } }));
    mount([
      loginsAnswer(fourWithChef()),
      {
        request: { query: SET_VENUE_KITCHEN_LOGIN, variables: { input: { venue_id: VENUE, role: 'KITCHEN', email: 'tv@cafe.in', password: 'tandoor-42' } } },
        result: saved,
      },
      loginsAnswer(ROLES.map((role) => (role === 'KITCHEN' ? login('KITCHEN', { email: 'tv@cafe.in', configured: true }) : login(role)))),
    ]);
    fireEvent.click(await screen.findByTestId('kitchen-role-kitchen-set'));
    expect(await screen.findByText('Kitchen screen login')).toBeInTheDocument();
    fill('tv@cafe.in', 'tandoor-42');

    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(notify.success).toHaveBeenCalledWith('Kitchen login saved. Any Kitchen screen that was open has been signed out.');
    expect(await screen.findByText(/Signs in as tv@cafe\.in/)).toBeInTheDocument();
  });

  it('keeps the dialog open with the server’s reason when it refuses', async () => {
    mount([
      loginsAnswer(fourWithChef()),
      {
        request: { query: SET_VENUE_KITCHEN_LOGIN, variables: { input: { venue_id: VENUE, role: 'OWNER', email: 'owner@cafe.in', password: 'tandoor-42' } } },
        result: { errors: [new GraphQLError('Not your venue', { extensions: { code: 'FORBIDDEN' } })] },
      },
    ]);
    fireEvent.click(await screen.findByTestId('kitchen-role-owner-set'));
    await screen.findByTestId('kitchen-login-form');
    fill('owner@cafe.in', 'tandoor-42');
    expect(await within(screen.getByTestId('kitchen-login-form')).findByText('Not your venue')).toBeInTheDocument();
    expect(notify.success).not.toHaveBeenCalled();
  });

});

describe('removing a login', () => {
  it('asks first, then removes it and says so', async () => {
    const removed = vi.fn(() => ({ data: { removeVenueKitchenLogin: login('CHEF') } }));
    mount([
      loginsAnswer(fourWithChef()),
      { request: { query: REMOVE_VENUE_KITCHEN_LOGIN, variables: { venue_id: VENUE, role: 'CHEF' } }, result: removed },
      loginsAnswer(ROLES.map((role) => login(role))),
    ]);
    fireEvent.click(await screen.findByTestId('kitchen-role-chef-remove'));
    expect(await screen.findByTestId('confirm-dialog-title')).toHaveTextContent('Remove the Chef login?');
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => expect(removed).toHaveBeenCalledTimes(1));
    expect(notify.success).toHaveBeenCalledWith('Chef login removed');
  });

  it('changes nothing when the owner keeps it', async () => {
    const removed = vi.fn();
    mount([loginsAnswer(fourWithChef()), { request: { query: REMOVE_VENUE_KITCHEN_LOGIN }, result: removed }]);
    fireEvent.click(await screen.findByTestId('kitchen-role-chef-remove'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(removed).not.toHaveBeenCalled();
  });

  it('reports a refusal', async () => {
    mount([
      loginsAnswer(fourWithChef()),
      {
        request: { query: REMOVE_VENUE_KITCHEN_LOGIN, variables: { venue_id: VENUE, role: 'CHEF' } },
        result: { errors: [new GraphQLError('Not your venue')] },
      },
    ]);
    fireEvent.click(await screen.findByTestId('kitchen-role-chef-remove'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Not your venue'));
    expect(notify.success).not.toHaveBeenCalled();
  });
});
