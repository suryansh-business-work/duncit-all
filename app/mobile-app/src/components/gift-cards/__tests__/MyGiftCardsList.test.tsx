import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { MyGiftCardsList } from '@/components/gift-cards/MyGiftCardsList';
import { GiftCardStatus } from '@/generated/graphql/graphql';
import type { GiftCard, MyGiftCards } from '@/hooks/useGiftCards';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const card = (id: string, over: Partial<GiftCard> = {}) =>
  ({
    id,
    code: `DUNC-${id}`,
    scope_type: 'CATEGORY',
    scope_category_id: 'spo',
    scope_name: 'Sports',
    scope_image_url: '',
    scope_image_front_url: '',
    scope_image_back_url: '',
    design_name: '',
    initial_amount: 500,
    balance: 500,
    status: GiftCardStatus.Active,
    recipient_email: '',
    recipient_name: '',
    message: '',
    redeemed: false,
    redeemed_at: null,
    expires_at: '2027-12-31T00:00:00.000Z',
    created_at: '2027-01-01T00:00:00.000Z',
    sender_name: '',
    ...over,
  }) as unknown as GiftCard;

const show = (cards: MyGiftCards | null, over: { loading?: boolean; error?: boolean } = {}) =>
  renderWithProviders(
    <MyGiftCardsList
      cards={cards}
      loading={over.loading ?? false}
      error={over.error ?? false}
      currency="₹"
      senderName="Asha"
    />,
  );

afterEach(() => jest.useRealTimers());

describe('MyGiftCardsList', () => {
  it('lists the held cards, then the gifted ones with who received them', () => {
    show({
      owned: [card('o1')],
      gifted: [card('g1', { recipient_email: 'ravi@example.com', recipient_name: 'Ravi' })],
    } as MyGiftCards);
    expect(screen.getByTestId('gift-card-row-o1')).toBeOnTheScreen();
    expect(screen.getByTestId('gift-card-row-g1')).toHaveTextContent(/Ravi/);
    expect(screen.getByTestId('gift-card-row-o1')).not.toHaveTextContent(/Ravi/);
  });

  it('says a code was copied, and takes the line away again', async () => {
    jest.useFakeTimers();
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    show({ owned: [card('o1')], gifted: [] } as unknown as MyGiftCards);

    await act(async () => {
      fireEvent.press(screen.getByTestId('gift-card-copy-o1'));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('DUNC-o1');
    expect(screen.getByTestId('gift-cards-notice')).toBeOnTheScreen();

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.queryByTestId('gift-cards-notice')).toBeNull();
  });

  it('shows the failed, loading and empty states', () => {
    show(null, { error: true });
    expect(screen.getByTestId('gift-cards-error')).toBeOnTheScreen();
    screen.unmount();

    show(null, { loading: true });
    expect(screen.getByTestId('gift-cards-loading', { includeHiddenElements: true })).toBeTruthy();
    screen.unmount();

    show(null);
    expect(screen.getByTestId('gift-cards-empty')).toBeOnTheScreen();
  });
});
