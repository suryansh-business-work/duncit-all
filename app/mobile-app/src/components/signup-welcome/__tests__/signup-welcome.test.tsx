import { fireEvent, screen } from '@testing-library/react-native';

import { SettingUp } from '../SettingUp';
import { VerifyEmailNotice } from '../VerifyEmailNotice';
import { useMeStore } from '@/stores/me.store';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockSection = jest.fn();
jest.mock('@/components/account/EmailVerificationSection', () => ({
  EmailVerificationSection: (props: { onVerified: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    mockSection(props);
    return (
      <Text testID="section-verify" onPress={props.onVerified}>
        section
      </Text>
    );
  },
}));

const refetch = jest.fn(async () => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  useMeStore.setState({ refetch });
  useSignupWelcomeStore.getState().clear();
});

describe('SettingUp', () => {
  it('names what is done, what is loading and what is left, as one busy region', () => {
    renderWithProviders(<SettingUp />);
    expect(screen.getByTestId('setting-up').props['aria-label']).toBe('Setting things up');
    expect(screen.getByTestId('setting-up-done')).toHaveTextContent('Account created');
    expect(screen.getByTestId('setting-up-busy')).toHaveTextContent('Finding pods near you');
    expect(screen.getByTestId('setting-up-waiting')).toHaveTextContent('Ready');
  });
});

describe('VerifyEmailNotice', () => {
  it('says nothing to an account with no address waiting', () => {
    useSignupWelcomeStore.getState().joined(null);
    renderWithProviders(<VerifyEmailNotice />);
    expect(screen.queryByTestId('verify-email-notice')).toBeNull();
  });

  it('mails a code only once asked to, and closes without verifying', () => {
    useSignupWelcomeStore.getState().joined('new@duncit.com');
    renderWithProviders(<VerifyEmailNotice />);
    expect(
      screen.getByText('Verify new@duncit.com to get receipts and tickets there.'),
    ).toBeTruthy();
    expect(mockSection).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('verify-email-action'));
    expect(mockSection).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'new@duncit.com', verified: false, autoSend: true }),
    );
    fireEvent.press(screen.getByTestId('verify-email-dialog-backdrop'));
    expect(screen.queryByTestId('section-verify')).toBeNull();
    expect(screen.getByTestId('verify-email-notice')).toBeTruthy();
  });

  it('says the address is verified and re-reads the account', () => {
    useSignupWelcomeStore.getState().joined('new@duncit.com');
    renderWithProviders(<VerifyEmailNotice />);
    fireEvent.press(screen.getByTestId('verify-email-action'));
    fireEvent.press(screen.getByTestId('section-verify'));
    expect(screen.getByTestId('verify-email-done')).toHaveTextContent('Email verified.');
    expect(screen.queryByTestId('verify-email-notice')).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
