import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { wishlistKey } from '@duncit/utils';

import { AddressBookSection } from '@/components/account/AddressBookSection';
import { CartPodGroup } from '@/components/cart/CartPodGroup';
import { WishlistTab } from '@/components/cart/WishlistTab';
import { DraftRow } from '@/components/host-manage/HostDraftsSection/DraftRow';
import { graphqlRequest } from '@/services/graphql.client';
import { cartLineKey, type CartLine } from '@/stores/cart.store';
import { useWishlistStore } from '@/stores/wishlist.store';
import { getItem } from '@/services/secure-storage';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));
const mockRequest = graphqlRequest as jest.Mock;

const line: CartLine = {
  pod_id: 'p1',
  pod_title: 'Sunset Jam',
  club_slug: 'club-one',
  product_id: 'a',
  variant_id: '',
  variant_label: '',
  product_name: 'Alpha Tee',
  image_url: '',
  unit_cost: 100,
  quantity: 1,
  max_quantity: 3,
};

/** Swipe the row open, then press the Delete it uncovers (the confirm step). */
function swipeAndDelete(testID: string) {
  expect(screen.queryByTestId(`${testID}-delete`, { includeHiddenElements: true })).toBeNull();
  act(() => {
    fireGestureHandler(getByGestureTestId(testID), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 0 },
      { state: State.ACTIVE, translationX: -80 },
      { state: State.END, translationX: -80 },
    ]);
  });
  fireEvent.press(screen.getByTestId(`${testID}-delete`, { includeHiddenElements: true }));
}

beforeEach(() => mockRequest.mockReset());

describe('swipe to delete on a list row', () => {
  it('removes the swiped cart line through the same handler as its bin', () => {
    const onRemove = jest.fn();
    renderWithProviders(
      <CartPodGroup
        podId="p1"
        podTitle="Sunset Jam"
        lines={[line]}
        onSetQuantity={jest.fn()}
        onRemove={onRemove}
        onMoveToWishlist={jest.fn()}
      />,
    );
    swipeAndDelete(`cart-swipe-${cartLineKey(line)}`);
    expect(onRemove).toHaveBeenCalledWith(line);
  });

  it('removes the swiped product from the wishlist', async () => {
    const { quantity: _quantity, ...item } = line;
    jest.mocked(getItem).mockResolvedValue(JSON.stringify([item]));
    renderWithProviders(<WishlistTab onExploreShop={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId('wishlist-list')).toBeOnTheScreen());
    swipeAndDelete(`wishlist-swipe-${wishlistKey(item)}`);
    await waitFor(() => expect(useWishlistStore.getState().items).toEqual([]));
    expect(screen.getByTestId('wishlist-empty')).toBeOnTheScreen();
  });

  it('deletes the swiped saved address on the server', async () => {
    mockRequest.mockImplementation((doc: unknown) => {
      const source = JSON.stringify(doc);
      if (source.includes('MobileDeleteMyAddress'))
        return Promise.resolve({ deleteMyAddress: true });
      return Promise.resolve({
        myAddresses: [
          {
            id: 'a1',
            label: 'Home',
            name: 'Riya',
            phone: '9876543210',
            email: '',
            line1: '12 MG Road',
            line2: '',
            landmark: '',
            city: 'Pune',
            state: 'Maharashtra',
            pincode: '411001',
            country: 'India',
            is_default: true,
          },
        ],
      });
    });
    renderWithProviders(<AddressBookSection />);
    await waitFor(() => expect(screen.getByText('Home')).toBeOnTheScreen());
    // Not inside an async act: the swipe must render its Delete before the press.
    swipeAndDelete('address-swipe-a1');
    const deleteCall = () =>
      mockRequest.mock.calls.find((call) =>
        JSON.stringify(call[0]).includes('MobileDeleteMyAddress'),
      );
    await waitFor(() => expect(deleteCall()?.[1]).toEqual({ id: 'a1' }));
    // The list is asked again once the server has dropped the address.
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(3));
  });

  it('asks to delete the swiped draft', () => {
    const onDelete = jest.fn();
    renderWithProviders(
      <DraftRow
        draft={{ id: 'd1', pod_title: 'One', step: 0, updated_at: null }}
        expiring={false}
        onContinue={jest.fn()}
        onDelete={onDelete}
      />,
    );
    swipeAndDelete('draft-swipe-d1');
    expect(onDelete).toHaveBeenCalledWith('d1');
  });
});
