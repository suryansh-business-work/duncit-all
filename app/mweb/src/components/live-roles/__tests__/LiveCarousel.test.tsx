import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LiveCarousel from '../LiveCarousel';
import { renderLive, tree } from './fixtures';

const size = (node: Element, values: Record<string, number>) => {
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(node, key, { configurable: true, value });
  }
};

const activeDot = () =>
  [...screen.getByTestId('live-dots').children].findIndex((dot) => dot.hasAttribute('data-active'));

describe('LiveCarousel', () => {
  it('shows a single card with no dots', () => {
    renderLive(
      <LiveCarousel>
        <span>one</span>
      </LiveCarousel>
    );

    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.queryByTestId('live-dots')).not.toBeInTheDocument();
    fireEvent.scroll(screen.getByTestId('live-carousel'));
    expect(screen.queryByTestId('live-dots')).not.toBeInTheDocument();
  });

  it('moves the dot with the card in view, ending on the last one', () => {
    const view = renderLive(
      <LiveCarousel>
        <span>one</span>
        <span>two</span>
        <span>three</span>
      </LiveCarousel>
    );
    const row = screen.getByTestId('live-carousel');
    size(row, { scrollWidth: 900, clientWidth: 320 });
    size(row.firstElementChild as Element, { offsetWidth: 288 });
    expect(activeDot()).toBe(0);

    row.scrollLeft = 300;
    fireEvent.scroll(row);
    expect(activeDot()).toBe(1);

    row.scrollLeft = 580;
    fireEvent.scroll(row);
    expect(activeDot()).toBe(2);

    // A card that ends takes its dot with it.
    view.rerender(
      tree(
        <LiveCarousel>
          <span>one</span>
          <span>two</span>
        </LiveCarousel>
      )
    );
    expect(activeDot()).toBe(1);
  });
});
