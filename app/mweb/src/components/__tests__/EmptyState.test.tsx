import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EmptyState from '../EmptyState';
import { RADIUS } from '../../theme';

describe('EmptyState', () => {
  it('draws the state on a surface card with a small icon disc and runs the action', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        testId="cart-empty"
        icon={<span>icon</span>}
        title="Your cart is empty"
        hint="Add products from any Pod Shop."
        actionLabel="Explore Pod Shop"
        onAction={onAction}
      />,
    );
    expect(screen.getByTestId('cart-empty')).toHaveStyle({ borderRadius: `${RADIUS.surface}px` });
    expect(screen.getByText('icon').parentElement).toHaveStyle({ width: '40px', height: '40px' });
    expect(screen.getByTestId('cart-empty-hint')).toHaveTextContent('Add products from any Pod Shop.');
    fireEvent.click(screen.getByRole('button', { name: 'Explore Pod Shop' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('is just the icon and the line when there is no hint or action', () => {
    render(<EmptyState icon={<span>icon</span>} title="Nothing yet" />);
    expect(screen.getByTestId('empty-state-title')).toHaveTextContent('Nothing yet');
    expect(screen.queryByTestId('empty-state-hint')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
