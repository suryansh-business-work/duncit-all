import { render, screen } from '@testing-library/react';
import { Box } from '@mui/material';
import { describe, expect, it } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import { RISE_CHILDREN_SX, RISE_IN_SX } from '../riseChildren';

const css = () => Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');

describe('RISE_CHILDREN_SX', () => {
  it('gives each of the first entries its own turn and the rest the last one', () => {
    const sx = RISE_CHILDREN_SX as Record<string, { animationDelay?: string }>;
    expect(sx['& > :nth-child(2)'].animationDelay).toBe(`${motion.stagger}ms`);
    expect(sx['& > :nth-child(5)'].animationDelay).toBe(`${4 * motion.stagger}ms`);
    expect(sx['& > :nth-child(n + 6)'].animationDelay).toBe(`${5 * motion.stagger}ms`);
    expect(sx['& > :nth-child(7)']).toBeUndefined();
  });

  it('animates the entries it wraps and holds still for less motion', () => {
    render(
      <Box sx={RISE_CHILDREN_SX}>
        <span>first</span>
      </Box>,
    );
    expect(screen.getByText('first')).toBeInTheDocument();
    expect(css()).toContain(`${motion.base}ms`);
    expect(css()).toContain('prefers-reduced-motion');
  });
});

describe('RISE_IN_SX', () => {
  it('brings one block in once and holds it still for less motion', () => {
    render(<Box sx={RISE_IN_SX}>block</Box>);
    expect(screen.getByText('block')).toBeInTheDocument();
    expect(css()).toContain(`${motion.base}ms`);
    expect(css()).toContain('backwards');
    expect(css()).toContain('animation:none');
  });
});
