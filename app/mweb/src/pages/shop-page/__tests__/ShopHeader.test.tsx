import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ShopHeader from '../ShopHeader';

const navigate = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('../../../components/cart/CartContext', () => ({
  useCart: () => ({ lines: [{ quantity: 2 }, { quantity: 3 }] }),
}));
// Each has its own tests; here only the bar around them matters.
vi.mock('../../../components/app-header/HeaderDeliveryAddress', () => ({ default: () => <div /> }));
vi.mock('../../../components/pod-ordering/PodOrderingInfo', () => ({ default: () => <div /> }));

describe('ShopHeader', () => {
  it('counts every unit in the cart on the button that opens it', () => {
    render(<ShopHeader />);
    const cart = screen.getByTestId('shop-header-cart');
    expect(cart).toHaveAccessibleName('Open cart, 5 items');
    expect(cart).toHaveTextContent('5');
    fireEvent.click(cart);
    expect(navigate).toHaveBeenCalledWith('/cart');
  });

  it('opens the buyer’s shop orders from My Orders', () => {
    render(<ShopHeader />);
    fireEvent.click(screen.getByRole('button', { name: 'My Orders' }));
    expect(navigate).toHaveBeenCalledWith('/orders');
  });
});
