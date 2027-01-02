import { act, fireEvent, screen } from '@testing-library/react-native';

import { SignInLocation } from '@/components/SignInLocation';
import { hasNoSavedLocation, setLocationAfterSignIn } from '@/services/sign-in-location';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/sign-in-location');
jest.mock('@/components/LocationDialog', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    LocationDialog: ({ onClose }: { onClose: () => void }) => (
      <Text testID="city-picker" onPress={onClose}>
        picker
      </Text>
    ),
  };
});
const setLocation = jest.mocked(setLocationAfterSignIn);

const signIn = (surveyCompleted = true, referralPromptPending = false) =>
  act(async () => {
    useAuthStore.setState({
      token: 'jwt',
      surveyCompleted,
      referralPromptPending,
      locationPending: true,
    });
  });

beforeEach(() => {
  jest.clearAllMocks();
  setLocation.mockResolvedValue(false);
  // These accounts already hold a city, so no full-screen ask comes first.
  jest.mocked(hasNoSavedLocation).mockResolvedValue(false);
  useAuthStore.setState({
    token: null,
    surveyCompleted: true,
    referralPromptPending: false,
    locationPending: false,
  });
});

describe('SignInLocation', () => {
  it('asks once, as soon as somebody signs in', async () => {
    renderWithProviders(<SignInLocation />);
    expect(setLocation).not.toHaveBeenCalled();
    await signIn();
    expect(setLocation).toHaveBeenCalledTimes(1);
    expect(setLocation).toHaveBeenCalledWith('jwt', expect.any(Function));
    expect(useAuthStore.getState().locationPending).toBe(false);
    expect(screen.queryByTestId('city-picker')).toBeNull();
  });

  it('does not ask on a launch with a stored token', async () => {
    useAuthStore.setState({ token: 'jwt' });
    renderWithProviders(<SignInLocation />);
    await act(async () => undefined);
    expect(setLocation).not.toHaveBeenCalled();
  });

  it('opens the city picker when no city could be set, and it closes', async () => {
    setLocation.mockResolvedValue(true);
    renderWithProviders(<SignInLocation />);
    await signIn();
    fireEvent.press(screen.getByTestId('city-picker'));
    expect(screen.queryByTestId('city-picker')).toBeNull();
  });

  it('asks during the referral and survey steps but keeps the picker for the app', async () => {
    setLocation.mockResolvedValue(true);
    renderWithProviders(<SignInLocation />);
    await signIn(false, true);
    expect(setLocation).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('city-picker')).toBeNull();
    act(() => useAuthStore.getState().dismissReferralPrompt());
    expect(screen.queryByTestId('city-picker')).toBeNull();
    act(() => useAuthStore.getState().completeSurvey());
    expect(screen.getByTestId('city-picker')).toBeOnTheScreen();
  });

  it('takes the picker away with the session', async () => {
    setLocation.mockResolvedValue(true);
    renderWithProviders(<SignInLocation />);
    await signIn();
    act(() => useAuthStore.setState({ token: null }));
    expect(screen.queryByTestId('city-picker')).toBeNull();
  });
});
