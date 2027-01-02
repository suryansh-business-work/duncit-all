import { act, renderHook } from '@testing-library/react-native';

import { useProductCartLine } from '@/hooks/useProductCartLine';
import { useCartStore } from '@/stores/cart.store';

beforeEach(() => useCartStore.setState({ lines: [], hydrated: true }));

describe('useProductCartLine', () => {
  it('adds nothing while no pod sells the product', () => {
    const { result } = renderHook(() => useProductCartLine('p1', null, null, 0));
    act(() => result.current.updateQuantity(2));
    expect(useCartStore.getState().lines).toEqual([]);
    expect(result.current.lineQuantity).toBe(0);
  });
});
