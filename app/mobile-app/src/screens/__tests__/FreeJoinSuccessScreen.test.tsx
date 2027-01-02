import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { motion } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';

import { MobileCheckoutPodDocument } from '@/graphql/checkout';
import { TicketWalletLinksDocument } from '@/graphql/pod-history';
import type { TicketWalletLinks } from '@/hooks/useTicketWalletLinks';
import { FreeJoinSuccessScreen } from '@/screens/FreeJoinSuccessScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockDownloadTicket = jest.fn();
jest.mock('@/hooks/usePodHistory', () => ({
  usePodTicket: () => ({ download: mockDownloadTicket, busy: false }),
}));
const mockNavigate = jest.fn();
let mockRouteParams: { podId: string } | undefined = { podId: 'p1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
}));

const mockRequest = graphqlRequest as jest.Mock;

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Sunrise Run',
  pod_date_time: null,
  pod_type: 'FREE',
  pod_amount: 0,
  place_charges: [],
  pod_images_and_videos: [],
};

const noWallets: TicketWalletLinks = { apple_pass_url: null, google_save_url: null };

/** Answers the pod query with `answer`, the wallet links with `wallets`, and
 * every other request (coins, settings) with nothing. */
const answerPodWith = (answer: () => Promise<unknown>, wallets = noWallets) =>
  mockRequest.mockImplementation((document: unknown) => {
    if (document === MobileCheckoutPodDocument) return answer();
    if (document === TicketWalletLinksDocument)
      return Promise.resolve({ myEventTicketWalletLinks: wallets });
    return Promise.resolve({});
  });

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockClear();
  mockDownloadTicket.mockReset().mockResolvedValue(undefined);
  mockRouteParams = { podId: 'p1' };
});

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('FreeJoinSuccessScreen', () => {
  it('raises the confirmation in once the pod has loaded', async () => {
    answerPodWith(() => Promise.resolve({ pod }));
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<FreeJoinSuccessScreen />);
    timing.mockClear();
    expect(await screen.findByTestId('checkout-success')).toBeOnTheScreen();
    expect(rises(timing)).toBe(1);
    timing.mockRestore();
  });

  it('reads the joined pod and confirms the spot with no receipt or invoice', async () => {
    answerPodWith(() => Promise.resolve({ pod }));
    renderWithProviders(<FreeJoinSuccessScreen />);
    expect(screen.getByTestId('free-join-success-loading')).toBeOnTheScreen();
    expect(await screen.findByTestId('checkout-success')).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(
      MobileCheckoutPodDocument,
      { id: 'p1' },
      { auth: true },
    );
    expect(screen.queryByTestId('free-join-success-loading')).toBeNull();
    expect(screen.getByText('Sunrise Run')).toBeOnTheScreen();
    expect(screen.getByText(/This pod is free, so there is nothing to pay\./)).toBeOnTheScreen();
    expect(screen.queryByText('Amount paid')).toBeNull();
    expect(screen.queryByTestId('download-invoice')).toBeNull();
    // Nothing was paid, so the file is the ticket alone and the button says so.
    // The label's own text node: the button's icon adds text of its own to the whole.
    expect(within(screen.getByTestId('download-ticket')).getByText('Ticket')).toBeOnTheScreen();
    expect(screen.queryByText('Ticket & invoice')).toBeNull();
    // Neither wallet set up: no wallet buttons at all.
    expect(screen.queryByTestId('success-pod-wallets')).toBeNull();
  });

  it('offers the wallets the server returns links for, as on mWeb', async () => {
    answerPodWith(() => Promise.resolve({ pod }), {
      apple_pass_url: 'https://server.test/tickets/tok/ticket.pkpass',
      google_save_url: 'https://pay.google.com/gp/v/save/jwt',
    });
    renderWithProviders(<FreeJoinSuccessScreen />);

    const apple = await screen.findByTestId('success-pod-apple-wallet');
    expect(within(apple).getByText('Add to Apple Wallet')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('success-pod-google-wallet')).getByText('Add to Google Wallet'),
    ).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(
      TicketWalletLinksDocument,
      { podId: 'p1' },
      { auth: true },
    );
  });

  it('downloads the ticket for this pod and routes Home and to Pod History', async () => {
    answerPodWith(() => Promise.resolve({ pod }));
    renderWithProviders(<FreeJoinSuccessScreen />);
    fireEvent.press(await screen.findByTestId('download-ticket'));
    await waitFor(() => expect(mockDownloadTicket).toHaveBeenCalledWith('p1'));
    fireEvent.press(screen.getByTestId('success-home'));
    expect(mockNavigate).toHaveBeenCalledWith('Home');
    fireEvent.press(screen.getByTestId('success-profile'));
    expect(mockNavigate).toHaveBeenCalledWith('PodHistory');
  });

  it('says the pod could not be found when the query answers with none', async () => {
    answerPodWith(() => Promise.resolve({ pod: null }));
    renderWithProviders(<FreeJoinSuccessScreen />);
    expect(await screen.findByTestId('free-join-success-error')).toHaveTextContent(
      'Pod history record not found.',
    );
    expect(screen.queryByTestId('checkout-success')).toBeNull();
  });

  it('shows and logs a failed read', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const failure = new Error('Network down');
    answerPodWith(() => Promise.reject(failure));
    renderWithProviders(<FreeJoinSuccessScreen />);
    expect(await screen.findByTestId('free-join-success-error')).toHaveTextContent('Network down');
    expect(logError).toHaveBeenCalledWith('FreeJoinSuccessScreen', 'loadPod', {
      error: failure,
      podId: 'p1',
    });
    expect(screen.queryByTestId('free-join-success-loading')).toBeNull();
    logError.mockRestore();
  });

  it('asks for a blank pod id when the route carries none', async () => {
    mockRouteParams = undefined;
    answerPodWith(() => Promise.resolve({ pod: null }));
    renderWithProviders(<FreeJoinSuccessScreen />);
    await screen.findByTestId('free-join-success-error');
    expect(mockRequest).toHaveBeenCalledWith(MobileCheckoutPodDocument, { id: '' }, { auth: true });
  });

  // Leaving before the read lands must not write into an unmounted screen.
  it('drops an answer that lands after the screen is gone', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    answerPodWith(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const view = renderWithProviders(<FreeJoinSuccessScreen />);
    view.unmount();
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await act(async () => {
      resolve({ pod });
    });
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('still logs a failure that lands after the screen is gone', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    let reject: (reason: unknown) => void = () => undefined;
    answerPodWith(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    );
    const view = renderWithProviders(<FreeJoinSuccessScreen />);
    view.unmount();
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const late = new Error('late');
    await act(async () => {
      reject(late);
    });
    expect(logError).toHaveBeenCalledWith('FreeJoinSuccessScreen', 'loadPod', {
      error: late,
      podId: 'p1',
    });
    expect(consoleError).not.toHaveBeenCalled();
    logError.mockRestore();
    consoleError.mockRestore();
  });
});
