import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { MarketingAskBanner } from '@/components/home/MarketingAskBanner';
import { graphqlRequest } from '@/services/graphql.client';
import { getItem, setItem } from '@/services/secure-storage';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
// Home is on screen: the effect runs as a focused screen's would.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(effect, [effect]);
  },
}));

const request = graphqlRequest as jest.Mock;
const read = getItem as jest.Mock;
const write = setItem as jest.Mock;

const unanswered = {
  channel: 'EMAIL',
  reachable: true,
  enabled: true,
  agreed: false,
  agreed_at: null,
};
const onChoose = jest.fn();
const render = () => renderWithProviders(<MarketingAskBanner userId="u1" onChoose={onChoose} />);
const settle = () => act(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  read.mockResolvedValue(null);
  write.mockResolvedValue(undefined);
  request.mockResolvedValue({ myMarketingConsents: [unanswered] });
});

describe('MarketingAskBanner', () => {
  it('asks while a channel is on with no answer, and opens the choice', async () => {
    render();
    fireEvent.press(await screen.findByTestId('marketing-ask-choose'));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Choose how Duncit may send you offers and news.')).toBeTruthy();
    expect(read).toHaveBeenCalledWith('duncit.marketing_ask_dismissed.u1');
  });

  it('shows nothing once every channel is answered', async () => {
    request.mockResolvedValue({ myMarketingConsents: [{ ...unanswered, agreed: true }] });
    render();
    await waitFor(() => expect(request).toHaveBeenCalled());
    await settle();
    expect(screen.queryByTestId('marketing-ask-banner')).toBeNull();
  });

  it('is gone for good once closed, and asks the server nothing after that', async () => {
    render();
    fireEvent.press(await screen.findByTestId('marketing-ask-close'));
    expect(screen.queryByTestId('marketing-ask-banner')).toBeNull();
    expect(write).toHaveBeenCalledWith('duncit.marketing_ask_dismissed.u1', '1');
  });

  it('stays closed where it was closed before', async () => {
    read.mockResolvedValue('1');
    render();
    await settle();
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByTestId('marketing-ask-banner')).toBeNull();
  });

  it('shows nothing when the answer cannot be read, and still closes when saving fails', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    const first = render();
    await settle();
    expect(screen.queryByTestId('marketing-ask-banner')).toBeNull();
    first.unmount();

    write.mockRejectedValueOnce(new Error('full'));
    render();
    fireEvent.press(await screen.findByTestId('marketing-ask-close'));
    await settle();
    expect(screen.queryByTestId('marketing-ask-banner')).toBeNull();
  });
});
