import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import {
  AccountHealthCard,
  AccountInfoRow,
  AccountProfileHeader,
  EditAccountDialog,
} from '@/components/account';
import type { AccountHealth, AccountMe } from '@/hooks/useAccount';
import { renderWithProviders } from '@/utils/test-utils';

const mockShareProfile = jest.fn();
jest.mock('@/utils/share', () => ({ shareProfile: (...a: unknown[]) => mockShareProfile(...a) }));
beforeEach(() => mockShareProfile.mockClear());

// The avatar's photo/story interactions live in security-flows.test; stub it
// here so these header tests assert identity + actions only.
jest.mock('@/components/profile/ProfileAvatar', () => ({
  ProfileAvatar: () => null,
}));

jest.mock('@/hooks/useLocations', () => ({
  useLocations: () => ({
    locations: [
      {
        id: 'l1',
        location_name: 'Pune',
        city: 'Pune',
        state: 'Maharashtra',
        state_code: 'MH',
        country: 'India',
        country_code: 'in',
      },
    ],
  }),
}));

const me = {
  user_id: 'u1',
  first_name: 'Riya',
  last_name: 'Sharma',
  full_name: 'Riya Sharma',
  email: 'riya@duncit.com',
  phone_number: '9876543210',
  phone_extension: '+91',
  whatsapp_number: '9876543211',
  whatsapp_extension: '+91',
  profile_photo: null,
  bio: 'Hello there',
  city: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  dob: '1995-01-01',
  roles: ['USER'],
  status: 'ACTIVE',
  created_at: '2024-01-01',
} as unknown as AccountMe;

describe('AccountInfoRow', () => {
  it('shows the label and value, and is not a button without onPress', () => {
    renderWithProviders(<AccountInfoRow icon="email" label="Email" value="x@y.com" />);
    expect(screen.getByText('Email')).toBeOnTheScreen();
    expect(screen.getByText('x@y.com')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByLabelText('Verified')).toBeNull();
  });

  it('marks a verified value and opens the editor on press', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <AccountInfoRow icon="email" label="Email" value="x@y.com" verified onPress={onPress} />,
    );
    expect(screen.getByLabelText('Verified')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Email, x@y.com' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('AccountProfileHeader', () => {
  it('shows name and handle, and fires edit and share', () => {
    const onEdit = jest.fn();
    renderWithProviders(
      <AccountProfileHeader me={{ ...me, username: 'riya' } as AccountMe} onEdit={onEdit} />,
    );
    expect(screen.getByText('Riya Sharma')).toBeOnTheScreen();
    expect(screen.getByText('@riya')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('account-edit'));
    expect(onEdit).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('account-share'));
    expect(mockShareProfile).toHaveBeenCalledWith('u1', 'Riya Sharma', 'riya');
  });

  it('falls back to first + last name, with no handle line', () => {
    renderWithProviders(
      <AccountProfileHeader me={{ ...me, full_name: null } as AccountMe} onEdit={jest.fn()} />,
    );
    expect(screen.getByText('Riya Sharma')).toBeOnTheScreen();
    expect(screen.queryByText(/^@/)).toBeNull();
    fireEvent.press(screen.getByTestId('account-share'));
    // No handle on file, so the share link falls back to the user id.
    expect(mockShareProfile).toHaveBeenCalledWith('u1', 'Riya Sharma', undefined);
  });
});

describe('AccountHealthCard', () => {
  const health = (band: string): AccountHealth =>
    ({
      base_score: 100,
      delta_sum: 0,
      total_score: 100,
      band,
      adjustments: [],
    }) as unknown as AccountHealth;

  it.each([
    ['GREEN', 'Good'],
    ['YELLOW', 'Fair'],
    ['RED', 'Needs attention'],
  ])('labels the %s band "%s"', (band, label) => {
    renderWithProviders(<AccountHealthCard health={health(band)} />);
    expect(screen.getByTestId('account-health-band')).toHaveTextContent(label);
    // Without onPress the row is a plain summary, not a button.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is a button that opens the detail when onPress is provided', () => {
    const onPress = jest.fn();
    renderWithProviders(<AccountHealthCard health={health('GREEN')} onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Account Health' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('shows no chip for a band it does not know', () => {
    renderWithProviders(<AccountHealthCard health={health('PURPLE')} />);
    expect(screen.getByText('Account Health')).toBeOnTheScreen();
    expect(screen.queryByTestId('account-health-band')).toBeNull();
  });
});

describe('EditAccountDialog', () => {
  it('is hidden when closed', () => {
    renderWithProviders(
      <EditAccountDialog
        open={false}
        me={me}
        onClose={jest.fn()}
        onSave={jest.fn()}
        onSaveUsername={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('account-edit-submit')).toBeNull();
  });

  // Save is a <DuncitButton/>, which reports its state as `aria-disabled` —
  // `accessibilityState` is not among the props it forwards.
  const pressSaveWhenEnabled = async () => {
    await waitFor(() =>
      expect(screen.getByTestId('account-edit-submit').props['aria-disabled']).toBe(false),
    );
    fireEvent.press(screen.getByTestId('account-edit-submit'));
  };

  it('saves mapped values then closes', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    renderWithProviders(
      <EditAccountDialog
        open
        me={me}
        onClose={onClose}
        onSave={onSave}
        onSaveUsername={jest.fn()}
      />,
    );
    fireEvent.changeText(screen.getByTestId('field-first_name'), 'Riya R');
    await pressSaveWhenEnabled();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ first_name: 'Riya R', city: 'Pune' });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('shows an error when saving fails and can be dismissed', async () => {
    const onSave = jest.fn().mockRejectedValue(new Error('save failed'));
    renderWithProviders(
      <EditAccountDialog
        open
        me={me}
        onClose={jest.fn()}
        onSave={onSave}
        onSaveUsername={jest.fn()}
      />,
    );
    fireEvent.changeText(screen.getByTestId('field-first_name'), 'Riya R');
    await pressSaveWhenEnabled();
    await waitFor(() =>
      expect(screen.getByTestId('account-edit-error')).toHaveTextContent('save failed'),
    );
    fireEvent.press(screen.getByTestId('edit-account-close'));
  });
});
