import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useFeatureFlag, usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { useStudioMenu } from '@/hooks/useStudioMenu';
import { VenueFeaturesScreen } from '@/screens/VenueFeaturesScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useHiddenVenueOptionsStore } from '@/stores/hidden-venue-options.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  const { View } = jest.requireActual('react-native');
  return { AppHeader: () => <View testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: jest.fn(() => true),
  usePublicFeatureFlags: jest.fn(),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const signedInAs = (roles?: string[]) =>
  (useMe as jest.Mock).mockReturnValue({ data: roles && { me: { roles } } });
/** Answers the read with `stored` and each save with `saved`. */
const server = (stored: string[] | Error, saved: string[] | Error = []) =>
  request.mockImplementation((_document: unknown, variables?: { option_key?: string }) => {
    const answer = variables?.option_key ? saved : stored;
    if (answer instanceof Error) return Promise.reject(answer);
    return Promise.resolve({ myHiddenVenueOptions: answer, setMyVenueOption: answer });
  });
const switchOf = (key: string) => screen.getByTestId(`venue-feature-${key}-switch`);

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  useHiddenVenueOptionsStore.getState().reset();
  (useFeatureFlag as jest.Mock).mockReturnValue(true);
  (usePublicFeatureFlags as jest.Mock).mockReturnValue(undefined);
  signedInAs(['VENUE_OWNER']);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('VenueFeaturesScreen', () => {
  it('lists the menu in its groups, with what a venue cannot run without always on', async () => {
    server(['banners']);
    (usePublicFeatureFlags as jest.Mock).mockReturnValue([
      { key: VENUE_SMART_FLAGS.POS, enabled: true },
    ]);
    renderWithProviders(<VenueFeaturesScreen />);
    expect(screen.getByTestId('venue-features-loading')).toBeOnTheScreen();
    await screen.findByText('Food');
    expect(switchOf('banners').props.value).toBe(false);
    expect(switchOf('food-menu').props.value).toBe(true);
    expect(switchOf('withdrawal').props.value).toBe(true);
    expect(switchOf('withdrawal').props.disabled).toBe(true);
    expect(switchOf('banners').props.disabled).toBe(false);
    const withdrawal = within(screen.getByTestId('venue-feature-withdrawal'));
    expect(withdrawal.getByText('Always on')).toBeOnTheScreen();
    const pos = within(screen.getByTestId('venue-feature-smart-pos'));
    expect(pos.getByText('Comes with Smart')).toBeOnTheScreen();
  });

  it('switches a page off', async () => {
    server([], ['food-menu']);
    renderWithProviders(<VenueFeaturesScreen />);
    await screen.findByText('Food');
    fireEvent(switchOf('food-menu'), 'valueChange', false);
    await waitFor(() => expect(switchOf('food-menu').props.value).toBe(false));
    expect(request).toHaveBeenLastCalledWith(
      expect.anything(),
      { option_key: 'food-menu', shown: false },
      { auth: true },
    );
    expect(screen.queryByTestId('venue-features-not-saved')).toBeNull();
  });

  it('says when a switch could not be saved, and leaves it where it was', async () => {
    server([], new Error('offline'));
    renderWithProviders(<VenueFeaturesScreen />);
    await screen.findByText('Food');
    fireEvent(switchOf('nearby'), 'valueChange', false);
    expect(await screen.findByTestId('venue-features-not-saved')).toBeOnTheScreen();
    expect(switchOf('nearby').props.value).toBe(true);
    expect(warn).toHaveBeenCalledWith('venueFeatures', 'save', { error: expect.any(Error) });
  });

  it('offers a retry when the switches could not be read', async () => {
    server(new Error('offline'));
    renderWithProviders(<VenueFeaturesScreen />);
    await screen.findByTestId('venue-features-error');
    server([]);
    fireEvent.press(screen.getByTestId('venue-features-retry'));
    expect(await screen.findByText('Food')).toBeOnTheScreen();
  });

  it('has nothing to list until the account is known', async () => {
    server([]);
    signedInAs();
    renderWithProviders(<VenueFeaturesScreen />);
    expect(await screen.findByText(/Switch off what you do not use/)).toBeOnTheScreen();
    expect(screen.queryByText('Food')).toBeNull();
  });
});

describe('the Studio menu', () => {
  it('asks nothing for somebody who runs no venue', () => {
    server(['food-menu']);
    renderHook(() => useStudioMenu('HOST', ['HOST'], ['HOST'], false));
    expect(useHiddenVenueOptionsStore.getState().isLoading).toBe(false);
  });

  const keys = (menu: ReturnType<typeof useStudioMenu>) =>
    menu.sections.flatMap((section) => section.items.map((item) => item.key));

  it('drops a page the owner switched off, and has it back when it is on again', async () => {
    server(['food-menu']);
    const { result } = renderHook(() => useStudioMenu('VENUE', ['VENUE_OWNER'], ['VENUE'], true));
    await waitFor(() => expect(keys(result.current)).not.toContain('food-menu'));
    expect(keys(result.current)).toContain('food-orders');
    act(() => useHiddenVenueOptionsStore.setState({ data: [] }));
    expect(keys(result.current)).toContain('food-menu');
  });
});
