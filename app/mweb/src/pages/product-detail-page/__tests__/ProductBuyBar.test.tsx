import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProductBuyBar from '../ProductBuyBar';

const navigate = vi.fn();
const notify = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('../../../components/notify', () => ({ notify: (...args: unknown[]) => notify(...args) }));

const renderBar = (props: Partial<Parameters<typeof ProductBuyBar>[0]> = {}) => {
  const onUpdate = vi.fn();
  render(<ProductBuyBar price={100} inCart={0} maxQuantity={5} comingSoon={false} onUpdate={onUpdate} {...props} />);
  return onUpdate;
};

beforeEach(() => {
  navigate.mockReset();
  notify.mockReset();
});

describe('ProductBuyBar', () => {
  it('adds the picked quantity on top of the cart, and the toast leads to the cart', () => {
    const onUpdate = renderBar({ inCart: 1 });
    fireEvent.click(screen.getByTestId('product-qty-more'));
    expect(screen.getByTestId('product-add-to-cart')).toHaveTextContent('Add to cart · ₹200');
    fireEvent.click(screen.getByTestId('product-add-to-cart'));
    expect(onUpdate).toHaveBeenCalledWith(3);
    expect(screen.getByTestId('product-qty')).toHaveTextContent('1');

    expect(notify).toHaveBeenCalledWith('Item added', 'success', 3000, expect.objectContaining({ label: 'Go to cart' }));
    notify.mock.calls[0][3].onClick();
    expect(navigate).toHaveBeenCalledWith('/cart');
  });

  it('never lets the stepper pass the stock that is left', () => {
    renderBar({ inCart: 3 });
    fireEvent.click(screen.getByTestId('product-qty-more'));
    expect(screen.getByTestId('product-qty')).toHaveTextContent('2');
    expect(screen.getByTestId('product-qty-more')).toBeDisabled();
  });

  it('is out of stock, and inert, when there is none and none in the cart', () => {
    renderBar({ maxQuantity: 0 });
    expect(screen.getByTestId('product-add-to-cart')).toHaveTextContent('Out of stock');
    expect(screen.getByTestId('product-add-to-cart')).toBeDisabled();
    expect(screen.getByTestId('product-qty-less')).toBeDisabled();
    expect(screen.getByTestId('product-qty-more')).toBeDisabled();
  });

  it('says "Coming soon" and adds nothing while ordering is not open', () => {
    const onUpdate = renderBar({ comingSoon: true });
    expect(screen.getByTestId('product-add-to-cart')).toHaveTextContent('Coming soon');
    expect(screen.getByTestId('product-add-to-cart')).toBeDisabled();
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
