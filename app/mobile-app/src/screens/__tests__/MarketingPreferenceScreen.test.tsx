/** Offers and news on the phone: what each channel says, what a tap saves, and what a failure leaves behind. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import {
  MobileMarketingConsentsDocument,
  MobileSetMarketingConsentDocument,
} from '@/graphql/marketing-consent';
import { CommPreferenceScreen } from '@/screens/CommPreferenceScreen';
import { MarketingPreferenceScreen } from '@/screens/MarketingPreferenceScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockCommPreference = jest.fn();
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockPulled: (() => void)[] = [];
jest.mock('@/components/PullToRefresh', () => ({
  ...jest.requireActual('@/components/PullToRefresh'),
  useRefreshRegistration: (handler: () => void) => mockPulled.push(handler),
}));
// The phone's own permission has a suite of its own.
jest.mock('@/services/notifications.service', () => ({ pushAllowed: async () => true }));
jest.mock('@/hooks/useCommPreference', () => ({ useCommPreference: () => mockCommPreference() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));

const mockRequest = graphqlRequest as jest.Mock;
const row = (channel: string, over: Record<string, unknown> = {}) => ({
  channel,
  reachable: true,
  enabled: true,
  agreed: false,
  agreed_at: null,
  ...over,
});
const yes = { agreed: true, agreed_at: '2026-12-20T10:00:00.000Z' };
const start = [
  row('EMAIL'),
  row('WHATSAPP', { reachable: false, enabled: false }),
  row('PUSH', yes),
];

const answers = (
  save: () => Promise<unknown>,
  load = async () => ({ myMarketingConsents: start }),
) =>
  mockRequest.mockImplementation((document: unknown) =>
    document === MobileSetMarketingConsentDocument ? save() : load(),
  );
const saves = () =>
  mockRequest.mock.calls
    .filter(([document]) => document === MobileSetMarketingConsentDocument)
    .map(([, variables]) => variables);
const offline = async () => {
  throw new Error('offline');
};
const channel = async (name: string) =>
  within(await screen.findByTestId(`marketing-consent-${name}`));
const flip = async (name: string, on: boolean) => {
  const toggle = await screen.findByTestId(`marketing-consent-switch-${name}`);
  await act(async () => {
    fireEvent(toggle, 'valueChange', on);
  });
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

describe('MarketingPreferenceScreen', () => {
  it('shows a yes with its date, asks where there is none, and says why a channel cannot be chosen', async () => {
    answers(offline);
    renderWithProviders(<MarketingPreferenceScreen />);
    const email = await channel('EMAIL');
    expect(email.getByText('This is on, but you have not told us yes or no yet.')).toBeTruthy();
    const whatsapp = await channel('WHATSAPP');
    expect(whatsapp.getByText('Add a phone number to your account to choose this.')).toBeTruthy();
    const push = await channel('PUSH');
    expect(push.getByText(/^You said yes on /)).toBeTruthy();
    expect(screen.queryByTestId('marketing-consent-agree-PUSH')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(MobileMarketingConsentsDocument, undefined, {
      auth: true,
    });
  });

  it('records a yes from the button, busy while it saves', async () => {
    let finish: (value: unknown) => void = () => undefined;
    answers(() => new Promise((resolve) => (finish = resolve)));
    renderWithProviders(<MarketingPreferenceScreen />);
    fireEvent.press(await screen.findByTestId('marketing-consent-agree-EMAIL'));
    expect(await screen.findByTestId('marketing-consent-busy-EMAIL')).toBeTruthy();
    await act(async () =>
      finish({ setMyMarketingConsent: [row('EMAIL', yes), start[1], start[2]] }),
    );
    expect(screen.queryByTestId('marketing-consent-agree-EMAIL')).toBeNull();
    expect(saves()).toEqual([{ channel: 'EMAIL', agreed: true }]);
  });

  it('records a no from the switch', async () => {
    answers(async () => ({
      setMyMarketingConsent: [start[0], start[1], row('PUSH', { enabled: false })],
    }));
    renderWithProviders(<MarketingPreferenceScreen />);
    await flip('PUSH', false);
    expect((await channel('PUSH')).queryByText(/^You said yes on /)).toBeNull();
    expect(saves()).toEqual([{ channel: 'PUSH', agreed: false }]);
  });

  it('keeps the old answer and says so when a save fails', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    answers(offline);
    renderWithProviders(<MarketingPreferenceScreen />);
    await flip('PUSH', false);
    expect(await screen.findByTestId('marketing-preference-save-error')).toBeTruthy();
    expect((await channel('PUSH')).getByText(/^You said yes on /)).toBeTruthy();
    expect(error).toHaveBeenCalledWith(
      'useMarketingConsents',
      'save',
      expect.objectContaining({ channel: 'PUSH', agreed: false }),
    );
  });

  it('says it could not load rather than showing switches', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    answers(offline, offline as never);
    renderWithProviders(<MarketingPreferenceScreen />);
    expect(await screen.findByTestId('marketing-preference-error')).toBeTruthy();
    expect(error).toHaveBeenCalledWith('useMarketingConsents', 'load', expect.anything());
  });

  it('reads the answers again when the screen is pulled down', async () => {
    answers(offline);
    renderWithProviders(<MarketingPreferenceScreen />);
    await channel('EMAIL');
    const loads = () =>
      mockRequest.mock.calls.filter(([doc]) => doc === MobileMarketingConsentsDocument).length;
    expect(loads()).toBe(1);
    await act(async () => mockPulled.at(-1)?.());
    expect(loads()).toBe(2);
  });

  it('writes nothing once the screen is closed', async () => {
    let finish: (value: unknown) => void = () => undefined;
    answers(offline, () => new Promise((resolve) => (finish = resolve)) as never);
    const view = renderWithProviders(<MarketingPreferenceScreen />);
    view.unmount();
    await act(async () => finish({ myMarketingConsents: start }));
    expect(view.toJSON()).toBeNull();
  });
});

describe('the hub', () => {
  it('leads to it', async () => {
    mockCommPreference.mockReturnValue({
      isLoading: false,
      loadFailed: false,
      preference: { channels: [] },
    });
    renderWithProviders(<CommPreferenceScreen />);
    fireEvent.press(await screen.findByTestId('comm-channel-MARKETING'));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('MarketingPreference'));
  });
});
