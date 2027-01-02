import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { CartProvider, useCart } from '../../../components/cart/CartContext';
import { useProductCartLine } from '../useProductCartLine';

const pod = {
  pod_id: 'pod-1',
  pod_title: 'Sunday Yoga',
  club_slug: 'yoga-club',
  product_name: 'Yoga Mat',
  image_url: 'https://img/pod.jpg',
  unit_cost: 1499,
  available_count: 4,
};

const renderLine = (shownPod: any, variant: any) =>
  renderHook(() => ({ line: useProductCartLine('prod-1', shownPod, variant), cart: useCart() }), {
    wrapper: CartProvider,
  });

describe('useProductCartLine', () => {
  beforeEach(() => localStorage.clear());

  it('adds nothing while no pod sells the product', () => {
    const { result } = renderLine(null, null);
    act(() => result.current.line.updateQuantity(2));
    expect(result.current.cart.lines).toEqual([]);
    expect(result.current.line.lineQuantity).toBe(0);
  });

  it('writes a product without variants from the pod listing', () => {
    const { result } = renderLine(pod, null);
    act(() => result.current.line.updateQuantity(2));
    expect(result.current.cart.lines).toEqual([
      expect.objectContaining({
        pod_id: 'pod-1',
        product_id: 'prod-1',
        variant_id: '',
        variant_label: '',
        image_url: 'https://img/pod.jpg',
        unit_cost: 1499,
        max_quantity: 4,
        free_delivery_above: null,
        quantity: 2,
      }),
    ]);
    expect(result.current.line.lineQuantity).toBe(2);
  });

  it("writes the shown variant's own photo, price and label", () => {
    const variant = { id: 'var-2', option_label: 'Red / L', unit_cost: 1999, images: ['https://img/red.jpg'] };
    const { result } = renderLine({ ...pod, free_delivery_above: 999 }, variant);
    act(() => result.current.line.updateQuantity(1));
    expect(result.current.cart.lines[0]).toEqual(
      expect.objectContaining({
        variant_id: 'var-2',
        variant_label: 'Red / L',
        image_url: 'https://img/red.jpg',
        unit_cost: 1999,
        free_delivery_above: 999,
        quantity: 1,
      }),
    );
    expect(result.current.line.lineQuantity).toBe(1);
  });
});
