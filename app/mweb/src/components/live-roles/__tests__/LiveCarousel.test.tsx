import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LiveCarousel from '../LiveCarousel';
import { renderLive, tree } from './fixtures';

const size = (node: Element, values: Record<string, number>) => {
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(node, key, { configurable: true, value });
  }
};

const dots = () => [...screen.getByTestId('live-dots').children];
const activeDot = () => dots().findIndex((dot) => dot.hasAttribute('data-active'));

const three = (compact = false) => (
  <LiveCarousel compact={compact}>
    <span>one</span>
    <span>two</span>
    <span>three</span>
  </LiveCarousel>
);

describe('LiveCarousel', () => {
  it('draws a single card on its own, with room under it only at full size', () => {
    const view = renderLive(
      <LiveCarousel compact={false}>
        <span>one</span>
      </LiveCarousel>
    );

    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.queryByTestId('live-carousel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-dots')).not.toBeInTheDocument();
    expect(getComputedStyle(screen.getByTestId('live-single')).paddingBottom).toBe('12px');

    view.rerender(
      tree(
        <LiveCarousel compact>
          <span>one</span>
        </LiveCarousel>
      )
    );
    expect(getComputedStyle(screen.getByTestId('live-single')).paddingBottom).toBe('0px');
  });

  it('moves the dot with the card in view and widens it', () => {
    const view = renderLive(three());
    const row = screen.getByTestId('live-carousel');
    size(row.firstElementChild as Element, { offsetWidth: 342 });
    expect(activeDot()).toBe(0);
    expect(getComputedStyle(dots()[0]).width).toBe('18px');
    expect(getComputedStyle(dots()[1]).width).toBe('6px');

    // A card and the gap after it.
    row.scrollLeft = 350;
    fireEvent.scroll(row);
    expect(activeDot()).toBe(1);

    row.scrollLeft = 700;
    fireEvent.scroll(row);
    expect(activeDot()).toBe(2);

    // A card that ends takes its dot with it.
    view.rerender(
      tree(
        <LiveCarousel compact={false}>
          <span>one</span>
          <span>two</span>
        </LiveCarousel>
      )
    );
    expect(activeDot()).toBe(1);
  });

  it('keeps the cards but drops the dots while the page is read', () => {
    renderLive(three(true));

    expect(screen.getByTestId('live-carousel').children).toHaveLength(3);
    expect(screen.queryByTestId('live-dots')).not.toBeInTheDocument();
  });
});
