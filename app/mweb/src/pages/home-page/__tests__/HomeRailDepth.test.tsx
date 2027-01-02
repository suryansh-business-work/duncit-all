import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomeRail from '../HomeRail';

const rail = (depth?: boolean) =>
  render(
    <HomeRail testId="rail" depth={depth}>
      <span key="a">first card</span>
      <span key="b">second card</span>
      {null}
    </HomeRail>,
  );

describe('HomeRail depth', () => {
  it('wraps each card of a depth rail, and only the cards', () => {
    const { container } = rail(true);
    expect(container.querySelectorAll('[data-depth]')).toHaveLength(2);
    expect(screen.getByText('first card').parentElement).toHaveAttribute('data-depth');
  });

  it('leaves the entries as they are otherwise', () => {
    const { container } = rail();
    expect(container.querySelectorAll('[data-depth]')).toHaveLength(0);
    expect(screen.getByText('second card')).toBeInTheDocument();
  });
});
