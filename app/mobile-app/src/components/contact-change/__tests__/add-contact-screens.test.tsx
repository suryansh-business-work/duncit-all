import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CityLaunchNotify } from '@/components/city-launch/CityLaunchNotify';
import { MembershipNotifyCard } from '@/components/membership/MembershipNotifyCard';
import { SecuritySection } from '@/components/account/SecuritySection';
import { useBouncer } from '@/hooks/useBouncer';
import { useCommPreference } from '@/hooks/useCommPreference';
import { CallbackScreen } from '@/screens/CallbackScreen';
import { SmsPreferenceScreen } from '@/screens/SmsPreferenceScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore, type MeData } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => jest.fn() }));
jest.mock('@/hooks/useBouncer', () => ({ useBouncer: jest.fn() }));
jest.mock('@/hooks/useSignupContactCheck', () => ({ useSignupPhoneCheck: () => 'FREE' }));
jest.mock('@/hooks/useCommPreference', () => ({ useCommPreference: jest.fn() }));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (_key: string, fallback: boolean) => fallback ?? false,
}));
jest.mock('@/components/comm-preference', () => ({ AuthMessagesCard: () => null }));
jest.mock('@/components/support/CallbackHistory', () => ({ CallbackHistory: () => null }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
}));

const signedInAs = (me: Record<string, unknown>) =>
  useMeStore.setState({
    data: { me: me as unknown as MeData['me'] },
    refetch: jest.fn().mockResolvedValue(undefined),
  });

/** The add-and-prove sheet, opened from whatever needed the contact. */
const opensSheetFrom = (testID: string) => {
  expect(screen.queryByTestId('change-contact-sheet')).toBeNull();
  fireEvent.press(screen.getByTestId(testID));
  expect(screen.getByTestId('change-contact-sheet')).toBeOnTheScreen();
};

beforeEach(() => {
  useMeStore.setState({ data: undefined });
  (graphqlRequest as jest.Mock)
    .mockReset()
    .mockResolvedValue({ myConnectedAccounts: { has_password: false } });
  (useBouncer as jest.Mock).mockReturnValue({
    loadSupportTarget: jest.fn().mockResolvedValue({ bouncerSupportTarget: null }),
    requestCallback: jest.fn(),
  });
});

describe('a feature that needs an email the account does not hold', () => {
  it('offers to add one on the membership waitlist instead of a dead button', () => {
    signedInAs({ email: '' });
    renderWithProviders(<MembershipNotifyCard email="" subscribed={false} />);
    expect(screen.queryByTestId('membership-notify-cta')).toBeNull();
    opensSheetFrom('membership-notify-add-email');
  });

  it('keeps the notify button for an account with an address', () => {
    renderWithProviders(<MembershipNotifyCard email="riya@duncit.com" subscribed={false} />);
    expect(screen.getByText('riya@duncit.com')).toBeOnTheScreen();
    expect(screen.getByTestId('membership-notify-cta')).toBeOnTheScreen();
    expect(screen.queryByTestId('membership-notify-add-email')).toBeNull();
  });

  it('says the address is being added to the list while the ask is in the air', () => {
    (graphqlRequest as jest.Mock).mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<MembershipNotifyCard email="riya@duncit.com" subscribed={false} />);
    fireEvent.press(screen.getByTestId('membership-notify-cta'));

    expect(screen.getByTestId('membership-notify-cta').props['aria-busy']).toBe(true);
    expect(graphqlRequest).toHaveBeenCalledWith(expect.anything(), {}, { auth: true });
  });

  it('offers to add one in place of the password action', async () => {
    signedInAs({ email: '' });
    renderWithProviders(<SecuritySection />);
    expect(screen.queryByTestId('open-change-password')).toBeNull();
    expect(screen.getByText(/Add an email address to set a password/)).toBeOnTheScreen();
    opensSheetFrom('security-add-email');
  });

  it('keeps the password action for an account with an address', () => {
    signedInAs({ email: 'riya@duncit.com' });
    renderWithProviders(<SecuritySection />);
    expect(screen.getByTestId('open-change-password')).toBeOnTheScreen();
    expect(screen.queryByTestId('security-add-email')).toBeNull();
  });
});

describe('a feature that needs a number the account does not hold', () => {
  it('offers to add one before a callback can be asked for', () => {
    signedInAs({ phone_number: null, whatsapp_number: '' });
    renderWithProviders(<CallbackScreen />);
    expect(screen.queryByTestId('callback-request')).toBeNull();
    opensSheetFrom('callback-add-number');
  });

  it('lets an account with only a WhatsApp number ask for a callback', () => {
    signedInAs({ phone_number: null, whatsapp_number: '9876543210' });
    renderWithProviders(<CallbackScreen />);
    expect(screen.getByTestId('callback-request')).toBeOnTheScreen();
    expect(screen.queryByTestId('callback-add-number')).toBeNull();
  });

  it('adds a WhatsApp number on the city waitlist and carries on to the question', async () => {
    signedInAs({ email: 'riya@duncit.com' });
    const onSubscribe = jest.fn();
    renderWithProviders(
      <CityLaunchNotify
        city="Pune"
        subscribing={false}
        problem="WHATSAPP_REQUIRED"
        onSubscribe={onSubscribe}
        onSignIn={jest.fn()}
      />,
    );
    (graphqlRequest as jest.Mock).mockResolvedValue({ requestContactPhoneChangeOtp: {} });
    opensSheetFrom('city-launch-add-whatsapp');

    fireEvent.changeText(screen.getByTestId('field-number'), '9876543210');
    await waitFor(() => expect(screen.getByTestId('contact-change-send')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-send'));
    fireEvent.changeText(await screen.findByTestId('field-otp'), '654321');
    await waitFor(() => expect(screen.getByTestId('contact-change-verify')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('contact-change-verify'));

    fireEvent.press(await screen.findByTestId('city-launch-share-location-yes'));
    expect(onSubscribe).toHaveBeenCalledWith(true);
  });

  it.each([
    ['offers to add one', false, true],
    ['offers nothing', true, false],
  ])('%s on SMS preferences when reachable is %s', (_label, reachable, offered) => {
    signedInAs({});
    (useCommPreference as jest.Mock).mockReturnValue({
      preference: { channels: [{ channel: 'SMS', reachable, destination: '+91 9876543210' }] },
      isLoading: false,
      loadFailed: false,
      refetch: jest.fn(),
    });
    renderWithProviders(<SmsPreferenceScreen />);
    expect(Boolean(screen.queryByTestId('sms-preference-add-number'))).toBe(offered);
  });
});
