import { fireEvent, screen } from '@testing-library/react-native';

import { GiftCardClaimScreen } from '@/screens/GiftCardClaimScreen';
import { GiftCardRedeemScreen } from '@/screens/GiftCardRedeemScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { code: 'GIFT-1' } }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/useGiftCards', () => ({ useFinanceCurrency: () => 'INR' }));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/gift-cards', () => ({
  GiftCardRedeemPanel: mockStub('redeem-panel'),
  GiftCardCodeRedeem: mockStub('code-redeem'),
  GiftCardPhysicalRedeem: mockStub('physical-redeem'),
  GiftCardHowItWorks: mockStub('how-it-works'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

describe('GiftCardClaimScreen', () => {
  it('looks the code up and offers the found card for redemption', async () => {
    mockRequest.mockResolvedValue({ giftCardByCode: { code: 'GIFT-1' } });
    renderWithProviders(<GiftCardClaimScreen />);
    expect(screen.getByTestId('gift-card-claim-loading')).toBeOnTheScreen();

    const panel = await screen.findByTestId('redeem-panel');
    expect(panel.props.card).toEqual({ code: 'GIFT-1' });
    expect(panel.props.currency).toBe('INR');
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { code: 'GIFT-1' }, { auth: true });
  });

  it('says so when no card answers to the code', async () => {
    mockRequest.mockResolvedValue({ giftCardByCode: null });
    renderWithProviders(<GiftCardClaimScreen />);
    expect(await screen.findByTestId('gift-card-claim-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('redeem-panel')).toBeNull();
  });

  it('shows the failure when the lookup is refused', async () => {
    mockRequest.mockRejectedValue(new Error('Card expired'));
    renderWithProviders(<GiftCardClaimScreen />);
    expect(await screen.findByTestId('gift-card-claim-error')).toHaveTextContent('Card expired');
  });
});

describe('GiftCardRedeemScreen', () => {
  it('opens on the code form and swaps to the printed card form', () => {
    renderWithProviders(<GiftCardRedeemScreen />);
    expect(screen.getByTestId('code-redeem')).toBeOnTheScreen();
    expect(screen.queryByTestId('physical-redeem')).toBeNull();
    expect(screen.getByTestId('gift-card-redeem-tab-code').props['aria-selected']).toBe(true);

    fireEvent.press(screen.getByTestId('gift-card-redeem-tab-physical'));
    expect(screen.getByTestId('gift-card-redeem-tab-physical').props['aria-selected']).toBe(true);
    expect(screen.getByTestId('physical-redeem')).toBeOnTheScreen();
    expect(screen.queryByTestId('code-redeem')).toBeNull();
    expect(screen.getByTestId('how-it-works')).toBeOnTheScreen();
  });
});
