import type { ComponentProps } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { BottomNav } from '@/components/BottomNav';
import { useComingSoonCity } from '@/hooks/useComingSoonCity';
import { useCartStore, selectCartCount } from '@/stores/cart.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useComingSoonCity', () => ({ useComingSoonCity: jest.fn(() => false) }));
jest.mock('@/stores/cart.store', () => ({
  useCartStore: jest.fn(),
  selectCartCount: jest.fn(),
}));

const routes = [
  { key: 'h', name: 'HomeTab' },
  { key: 'x', name: 'NotATab' },
  { key: 'c', name: 'Cart' },
];

const draw = (index: number, navigation = { emit: jest.fn(), navigate: jest.fn() }) => {
  const props = { state: { index, routes }, navigation } as unknown as ComponentProps<
    typeof BottomNav
  >;
  renderWithProviders(<BottomNav {...props} />);
  return navigation;
};

const count = (items: number) =>
  jest
    .mocked(useCartStore)
    .mockImplementation(((select: unknown) => (select === selectCartCount ? items : 0)) as never);

beforeEach(() => {
  count(0);
  jest.mocked(useComingSoonCity).mockReturnValue(false);
});

describe('BottomNav tabs', () => {
  it('slides the highlight by the tab’s place among the ones drawn', () => {
    draw(2);
    fireEvent(screen.getByTestId('tab-bar'), 'layout', {
      nativeEvent: { layout: { width: 216 } },
    });

    // Two tabs are drawn, so each gets half and the cart is the second one.
    expect(screen.getByTestId('tab-bar-highlight')).toHaveStyle({ width: 100 });
    expect(screen.queryByTestId('tab-bar-cart-count')).toBeNull();
  });

  it('shows how much is in the cart, once something is', () => {
    count(3);
    draw(0);
    expect(screen.getByTestId('tab-bar-cart-count')).toHaveTextContent('3');
    expect(screen.getByTestId('tab-bar-Cart').props['aria-label']).toContain('3');
  });

  it('opens a tab unless it is already open or the press was stopped', () => {
    const navigation = { emit: jest.fn(() => ({ defaultPrevented: false })), navigate: jest.fn() };
    draw(0, navigation);

    fireEvent.press(screen.getByTestId('tab-bar-HomeTab'));
    expect(navigation.navigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('tab-bar-Cart'));
    expect(navigation.navigate).toHaveBeenCalledWith('Cart');

    navigation.navigate.mockClear();
    navigation.emit.mockReturnValue({ defaultPrevented: true });
    fireEvent.press(screen.getByTestId('tab-bar-Cart'));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('is not drawn on the Home of a city that has not launched', () => {
    jest.mocked(useComingSoonCity).mockReturnValue(true);
    draw(0);
    expect(screen.queryByTestId('tab-bar')).toBeNull();
  });
});
