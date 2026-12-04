import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { VenueKitchenLogin, VenueKitchenRole } from '@duncit/utils';

import { VenueKitchenScreensCard } from '@/components/venue-food-desk/VenueKitchenScreensCard';
import { fetchKitchenLogins, removeKitchenLogin, setKitchenLogin } from '@/services/venue-kitchen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/venue-kitchen', () => ({
  fetchKitchenLogins: jest.fn(),
  setKitchenLogin: jest.fn(),
  removeKitchenLogin: jest.fn(),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
// The admin's date format is its own hook's concern; here a date reads back as it was given.
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const fetchLogins = jest.mocked(fetchKitchenLogins);
const saveLogin = jest.mocked(setKitchenLogin);
const dropLogin = jest.mocked(removeKitchenLogin);
const copyText = jest.mocked(Clipboard.setStringAsync);

const VENUE = '64b7f0c2a1e4c9d3f0a1b2c3';
const ROLES: VenueKitchenRole[] = ['OWNER', 'MANAGER', 'CHEF', 'KITCHEN'];
const login = (
  role: VenueKitchenRole,
  over: Partial<VenueKitchenLogin> = {},
): VenueKitchenLogin => ({
  role,
  email: '',
  configured: false,
  last_sign_in_at: null,
  ...over,
});
const chefSet = login('CHEF', {
  email: 'chef@cafe.in',
  configured: true,
  last_sign_in_at: '2026-12-02T10:00:00.000Z',
});
const withChef = () => ROLES.map((role) => (role === 'CHEF' ? chefSet : login(role)));
const linkOf = (role: string) => `https://partners-app.duncit.com/kitchen/${VENUE}/${role}`;

const mount = () => renderWithProviders(<VenueKitchenScreensCard venueId={VENUE} />);

beforeEach(() => {
  jest.clearAllMocks();
  fetchLogins.mockResolvedValue(withChef());
});

describe('VenueKitchenScreensCard', () => {
  it('lists every role with its Partners console link and whether its login is set', async () => {
    mount();
    for (const role of ROLES) {
      const id = role.toLowerCase();
      expect(await screen.findByTestId(`kitchen-role-${id}-link`)).toHaveTextContent(linkOf(id));
    }
    expect(screen.getByTestId('kitchen-role-chef-status')).toHaveTextContent(
      'Signs in as chef@cafe.in · Last signed in at 2026-12-02T10:00:00.000Z',
    );
    expect(screen.getByTestId('kitchen-role-owner-status')).toHaveTextContent(
      'No login yet. Set one before you share the link.',
    );
    expect(screen.getByTestId('kitchen-role-chef-remove')).toBeTruthy();
    expect(screen.queryByTestId('kitchen-role-owner-remove')).toBeNull();
    expect(fetchLogins).toHaveBeenCalledWith(VENUE);
  });

  it('says when the logins could not be loaded', async () => {
    fetchLogins.mockRejectedValue(new Error('Not your venue'));
    mount();
    expect(await screen.findByTestId('venue-kitchen-screens-error')).toHaveTextContent(
      /Not your venue/,
    );
  });

  it('copies a role’s link and says which one', async () => {
    copyText.mockResolvedValue(true);
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-manager-copy'));
    await waitFor(() =>
      expect(screen.getByTestId('venue-kitchen-screens-notice')).toHaveTextContent(
        'Manager link copied',
      ),
    );
    expect(copyText).toHaveBeenCalledWith(linkOf('manager'));
  });

  it('hands the link over in words when copying fails', async () => {
    copyText.mockRejectedValue(new Error('no clipboard'));
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-kitchen-copy'));
    await waitFor(() =>
      expect(screen.getByTestId('venue-kitchen-screens-notice')).toHaveTextContent(
        `Couldn’t copy the link. Here it is: ${linkOf('kitchen')}`,
      ),
    );
  });

  it('opens a role’s screen in the browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-owner-open'));
    expect(openURL).toHaveBeenCalledWith(linkOf('owner'));
  });

  it('sets a role’s login, says its screens were signed out, and reloads the list', async () => {
    saveLogin.mockResolvedValue(login('KITCHEN', { email: 'tv@cafe.in', configured: true }));
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-kitchen-set'));
    fireEvent.changeText(await screen.findByTestId('field-email'), 'tv@cafe.in');
    fireEvent.changeText(screen.getByTestId('field-new_password'), 'tandoor-42');
    fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'tandoor-42');
    fireEvent.press(screen.getByTestId('kitchen-login-save'));

    await waitFor(() =>
      expect(saveLogin).toHaveBeenCalledWith({
        venue_id: VENUE,
        role: 'KITCHEN',
        email: 'tv@cafe.in',
        password: 'tandoor-42',
      }),
    );
    expect(await screen.findByTestId('venue-kitchen-screens-notice')).toHaveTextContent(
      'Kitchen login saved. Any Kitchen screen that was open has been signed out.',
    );
    await waitFor(() => expect(fetchLogins).toHaveBeenCalledTimes(2));
  });

  it('refuses passwords that do not match without asking the server', async () => {
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-owner-set'));
    fireEvent.changeText(await screen.findByTestId('field-email'), 'owner@cafe.in');
    fireEvent.changeText(screen.getByTestId('field-new_password'), 'tandoor-42');
    fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'tandoor-43');
    fireEvent.press(screen.getByTestId('kitchen-login-save'));

    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(saveLogin).not.toHaveBeenCalled();
  });

  it('keeps the sheet open with the server’s reason when it refuses', async () => {
    saveLogin.mockRejectedValue(new Error('Not your venue'));
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-chef-set'));
    // A role that has a login opens with its e-mail already there; only the password is typed again.
    expect((await screen.findByTestId('field-email')).props.value).toBe('chef@cafe.in');
    fireEvent.changeText(screen.getByTestId('field-new_password'), 'tandoor-42');
    fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'tandoor-42');
    fireEvent.press(screen.getByTestId('kitchen-login-save'));

    expect(await screen.findByTestId('kitchen-login-error')).toHaveTextContent('Not your venue');
  });

  it('asks before removing a login, then removes it', async () => {
    dropLogin.mockResolvedValue(login('CHEF'));
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-chef-remove'));
    expect(await screen.findByText('Remove the Chef login?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('kitchen-remove-confirm-confirm'));

    await waitFor(() => expect(dropLogin).toHaveBeenCalledWith(VENUE, 'CHEF'));
    expect(await screen.findByTestId('venue-kitchen-screens-notice')).toHaveTextContent(
      'Chef login removed',
    );
  });

  it('reports a refused removal', async () => {
    dropLogin.mockRejectedValue(new Error('Not your venue'));
    mount();
    fireEvent.press(await screen.findByTestId('kitchen-role-chef-remove'));
    fireEvent.press(await screen.findByTestId('kitchen-remove-confirm-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('venue-kitchen-screens-notice')).toHaveTextContent(
        'Not your venue',
      ),
    );
  });
});
