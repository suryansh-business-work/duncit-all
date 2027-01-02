import { motion } from '@duncit/auth-tokens';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { logs } from '@duncit/logs';

import { IntroScreen } from '../IntroScreen';
import { useIntroSlidesStore } from '../useIntroSlides';
import { graphqlRequest } from '@/services/graphql.client';
import { useBrandingStore } from '@/stores/branding.store';
import { useIntroStore } from '@/stores/intro.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockReplace = jest.fn();
const mockGoBack = jest.fn();
const mockCanGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    replace: mockReplace,
    goBack: mockGoBack,
    canGoBack: mockCanGoBack,
  }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(async () => undefined),
}));

const request = graphqlRequest as jest.Mock;
const PICTURES = ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg'];

const answerWith = (urls: string[]) =>
  request.mockImplementation(async (document: { definitions: { name?: { value: string } }[] }) =>
    document.definitions[0]?.name?.value === 'MobileMemberIntroSlides'
      ? { memberIntroSlides: urls }
      : {},
  );

const pageTo = (x: number) =>
  fireEvent(screen.getByTestId('intro-pager'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x, y: 0 } },
  });
const { width } = jest.requireActual('react-native').Dimensions.get('window') as { width: number };

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack.mockReturnValue(false);
  useIntroSlidesStore.getState().reset();
  useBrandingStore.getState().reset();
  useIntroStore.setState({ seen: false });
});

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('IntroScreen', () => {
  it('raises the pictures in once; changing slide never replays it', () => {
    answerWith([]);
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<IntroScreen />);
    expect(rises(timing)).toBe(1);
    timing.mockClear();
    pageTo(width);
    expect(rises(timing)).toBe(0);
    timing.mockRestore();
  });

  it('draws Admin’s pictures behind and inside the slides', async () => {
    answerWith(PICTURES);
    renderWithProviders(<IntroScreen />);
    await waitFor(() => expect(screen.getByTestId('intro-backdrop')).toBeTruthy());
    expect(screen.getByTestId('intro-backdrop').props.source).toEqual({ uri: PICTURES[0] });
    for (const slide of ['find', 'meet', 'ticket']) {
      expect(screen.getByTestId(`intro-artwork-${slide}`)).toBeTruthy();
    }
    // The ticket slide names the two places a ticket can be sent.
    expect(screen.getByText('WhatsApp')).toBeTruthy();
    expect(screen.getByText('Email')).toBeTruthy();
  });

  it('uses the login picture from Branding while Admin has set no slide pictures', async () => {
    const login = 'https://cdn.test/login.jpg';
    request.mockImplementation(async () => ({
      memberIntroSlides: [],
      branding: { login_background_image_enabled: true, login_background_image_url: login },
    }));
    renderWithProviders(<IntroScreen />);
    await waitFor(() => expect(screen.getByTestId('intro-backdrop')).toBeTruthy());
    expect(screen.getByTestId('intro-backdrop').props.source).toEqual({ uri: login });
  });

  it('follows a swipe, never past either end', async () => {
    answerWith(PICTURES);
    renderWithProviders(<IntroScreen />);
    await waitFor(() => expect(screen.getByTestId('intro-backdrop')).toBeTruthy());
    expect(screen.getByText('Find pods near you')).toBeTruthy();

    pageTo(width);
    expect(screen.getByText('Meet people, not feeds')).toBeTruthy();
    expect(screen.getByTestId('intro-backdrop').props.source).toEqual({ uri: PICTURES[1] });

    pageTo(width * 2);
    pageTo(width * 9);
    expect(screen.getByText('Your ticket, where you want it')).toBeTruthy();
    pageTo(0);
    pageTo(-width);
    expect(screen.getByText('Find pods near you')).toBeTruthy();
  });

  it('jumps to the slide whose dot is pressed and says which one is in view', () => {
    answerWith([]);
    renderWithProviders(<IntroScreen />);
    fireEvent.press(screen.getByLabelText('Slide 3 of 3'));
    expect(screen.getByText('On email, on WhatsApp, or both.')).toBeTruthy();
    expect(screen.getByTestId('intro-dot-2').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('intro-dot-0').props.accessibilityState).toEqual({ selected: false });
  });

  it('draws icons instead when no pictures are set, without a backdrop', () => {
    answerWith([]);
    renderWithProviders(<IntroScreen />);
    expect(screen.queryByTestId('intro-backdrop')).toBeNull();
    expect(screen.queryByText('WhatsApp')).toBeNull();
    expect(screen.getByTestId('intro-artwork-find')).toBeTruthy();
  });

  it('keeps working and logs it when the pictures cannot be fetched', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('offline');
    request.mockRejectedValue(error);
    renderWithProviders(<IntroScreen />);
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('IntroScreen', 'memberIntroSlides', { error }),
    );
    expect(screen.queryByTestId('intro-backdrop')).toBeNull();
    expect(screen.getByTestId('intro-start')).toBeTruthy();
  });

  it.each([
    ['intro-start', 'Signup'],
    ['intro-login', 'Login'],
  ])('leaves by %s for %s and never shows again', (testID, route) => {
    answerWith([]);
    renderWithProviders(<IntroScreen />);
    fireEvent.press(screen.getByTestId(testID));
    expect(mockReplace).toHaveBeenCalledWith(route);
    expect(useIntroStore.getState().seen).toBe(true);
  });

  it('goes back to the login screen it was opened from', () => {
    mockCanGoBack.mockReturnValue(true);
    answerWith([]);
    renderWithProviders(<IntroScreen />);
    fireEvent.press(screen.getByTestId('intro-login'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('still opens sign-up when it was opened from the login screen', () => {
    mockCanGoBack.mockReturnValue(true);
    answerWith([]);
    renderWithProviders(<IntroScreen />);
    fireEvent.press(screen.getByTestId('intro-start'));
    expect(mockReplace).toHaveBeenCalledWith('Signup');
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});
