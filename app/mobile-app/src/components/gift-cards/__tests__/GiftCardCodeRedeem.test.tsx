import { fireEvent, screen } from '@testing-library/react-native';

import { GiftCardCodeRedeem } from '@/components/gift-cards/GiftCardCodeRedeem';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/useGiftCards', () => ({ useFinanceCurrency: () => 'INR' }));
// The looked-up card has its own suite; here only that a hit reaches it.
jest.mock('@/components/gift-cards/GiftCardRedeemPanel', () => ({
  GiftCardRedeemPanel: ({ card }: Readonly<{ card: { code: string } }>) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').Text, { testID: 'found-card' }, card.code),
}));

const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

describe('GiftCardCodeRedeem', () => {
  it('keeps the check disabled until a code is typed, then looks it up', async () => {
    mockRequest.mockResolvedValue({ giftCardByCode: { code: 'DUN-1' } });
    renderWithProviders(<GiftCardCodeRedeem />);
    expect(screen.getByTestId('gift-card-check').props['aria-disabled']).toBe(true);

    fireEvent.changeText(screen.getByTestId('gift-card-code-input'), 'dun-1');
    expect(screen.getByTestId('gift-card-check').props['aria-disabled']).toBe(false);
    fireEvent.press(screen.getByTestId('gift-card-check'));

    expect(await screen.findByTestId('found-card')).toHaveTextContent('DUN-1');
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { code: 'DUN-1' }, { auth: true });
  });

  it('looks up from the keyboard too, and says why a lookup was refused', async () => {
    mockRequest.mockRejectedValue(new Error('Card expired'));
    renderWithProviders(<GiftCardCodeRedeem />);
    fireEvent.changeText(screen.getByTestId('gift-card-code-input'), 'nope');
    fireEvent(screen.getByTestId('gift-card-code-input'), 'submitEditing');

    expect(await screen.findByTestId('gift-card-lookup-error')).toHaveTextContent('Card expired');
    expect(screen.queryByTestId('found-card')).toBeNull();
  });
});
