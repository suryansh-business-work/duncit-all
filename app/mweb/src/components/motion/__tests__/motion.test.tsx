import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import DepthItem from '../DepthItem';
import Entrance from '../Entrance';

const css = () => Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');

describe('Entrance', () => {
  it.each([
    [0, 0],
    [3, 3 * motion.stagger],
    [40, 5 * motion.stagger],
  ])('starts place %s after its turn, and holds still for less motion', (enter, delay) => {
    render(
      <Entrance enter={enter}>
        <span>here</span>
      </Entrance>,
    );
    expect(screen.getByText('here').parentElement).toHaveAttribute('data-enter', String(enter));
    expect(css()).toContain(`${motion.base}ms`);
    expect(css()).toContain(`${delay}ms backwards`);
    expect(css()).toContain('prefers-reduced-motion');
  });
});

describe('DepthItem', () => {
  it('follows the row’s own scroll, where the browser can', () => {
    render(
      <DepthItem>
        <span>card</span>
      </DepthItem>,
    );
    expect(screen.getByText('card').parentElement).toHaveAttribute('data-depth');
    expect(css()).toContain('view(inline)');
    expect(css()).toContain(`scale(${motion.depthScale})`);
  });
});
