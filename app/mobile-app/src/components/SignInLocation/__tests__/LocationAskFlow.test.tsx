import { act, fireEvent, screen } from '@testing-library/react-native';
import { Modal } from 'react-native';
import { logs } from '@duncit/logs';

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
const noSaved = jest.mocked(hasNoSavedLocation);

const signIn = (surveyCompleted = true) =>
  act(async () => {
    useAuthStore.setState({ token: 'jwt', surveyCompleted, locationPending: true });
  });

const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(() => {
  jest.clearAllMocks();
  noSaved.mockResolvedValue(true);
  setLocation.mockResolvedValue(false);
  useAuthStore.setState({
    token: null,
    surveyCompleted: true,
    referralPromptPending: false,
    locationPending: false,
  });
});

describe('the full-screen location ask', () => {
  it('asks before the OS does when the account has no saved city', async () => {
    renderWithProviders(<SignInLocation />);
    await signIn();
    expect(screen.getByText('See what’s happening near you')).toBeOnTheScreen();
    expect(screen.getByText('Allow location access')).toBeOnTheScreen();
    expect(screen.getByText('Choose my city myself')).toBeOnTheScreen();
    expect(setLocation).not.toHaveBeenCalled();
  });

  it('waits for the survey before it covers the screen', async () => {
    renderWithProviders(<SignInLocation />);
    await signIn(false);
    expect(screen.queryByTestId('location-ask')).toBeNull();
    act(() => useAuthStore.getState().completeSurvey());
    expect(screen.getByTestId('location-ask')).toBeOnTheScreen();
  });

  it('asks the OS on Allow and closes when a city is set', async () => {
    let answer: (needsPick: boolean) => void = () => undefined;
    setLocation.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWithProviders(<SignInLocation />);
    await signIn();
    await press('location-ask-allow');
    expect(setLocation).toHaveBeenCalledWith('jwt', expect.any(Function));
    expect(screen.getByTestId('location-ask')).toBeOnTheScreen();
    await act(async () => answer(false));
    expect(screen.queryByTestId('location-ask')).toBeNull();
    expect(screen.queryByTestId('city-picker')).toBeNull();
  });

  it('opens the city picker when Allow leaves no city', async () => {
    setLocation.mockResolvedValue(true);
    renderWithProviders(<SignInLocation />);
    await signIn();
    await press('location-ask-allow');
    expect(screen.queryByTestId('location-ask')).toBeNull();
    expect(screen.getByTestId('city-picker')).toBeOnTheScreen();
  });

  it('opens the picker too, and logs, when setting the city fails', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    setLocation.mockRejectedValue(new Error('no network'));
    renderWithProviders(<SignInLocation />);
    await signIn();
    await press('location-ask-allow');
    expect(screen.getByTestId('city-picker')).toBeOnTheScreen();
    expect(warn).toHaveBeenCalledWith('auth', 'sign-in-location', { error: expect.any(Error) });
  });

  it('opens the existing picker to choose by hand, and closing it ends the ask', async () => {
    renderWithProviders(<SignInLocation />);
    await signIn();
    await press('location-ask-manual');
    expect(setLocation).not.toHaveBeenCalled();
    await press('city-picker');
    expect(screen.queryByTestId('city-picker')).toBeNull();
    expect(screen.queryByTestId('location-ask')).toBeNull();
  });

  it('takes the back button as choosing by hand', async () => {
    const { UNSAFE_getByType } = renderWithProviders(<SignInLocation />);
    await signIn();
    act(() => UNSAFE_getByType(Modal).props.onRequestClose());
    expect(screen.getByTestId('city-picker', { includeHiddenElements: true })).toBeTruthy();
  });

  it('tells a late answer it was given up on', async () => {
    setLocation.mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<SignInLocation />);
    await signIn();
    await press('location-ask-allow');
    const abandoned = setLocation.mock.calls[0]![1]!;
    expect(abandoned()).toBe(false);
    await press('location-ask-manual');
    expect(abandoned()).toBe(true);
  });

  it('is dropped if the session ends before the account answers', async () => {
    let answer: (none: boolean) => void = () => undefined;
    noSaved.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWithProviders(<SignInLocation />);
    await signIn();
    act(() => useAuthStore.setState({ token: null }));
    await act(async () => answer(true));
    expect(screen.queryByTestId('location-ask')).toBeNull();
    expect(setLocation).not.toHaveBeenCalled();
  });
});
