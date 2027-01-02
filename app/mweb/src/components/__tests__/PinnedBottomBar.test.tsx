import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { dock } from '@duncit/auth-tokens';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../PinnedBottomBar';

describe('PinnedBottomBar', () => {
  it('floats the actions on a rounded surface, leaving the page beside it clickable', () => {
    render(
      <PinnedBottomBar testId="bar">
        <button type="button">Order food</button>
      </PinnedBottomBar>,
    );
    const outer = screen.getByTestId('bar');
    const surface = screen.getByRole('button', { name: 'Order food' }).parentElement;
    expect(outer).toHaveStyle({ position: 'fixed', pointerEvents: 'none', paddingLeft: `${dock.inset}px` });
    expect(surface).toHaveStyle({ borderRadius: `${dock.radius}px`, pointerEvents: 'auto' });
  });

  it('reserves the dock and both its gaps under a page, over the home indicator', () => {
    expect(PINNED_BAR_ROOM).toBe(`calc(${dock.height + dock.gap * 2}px + env(safe-area-inset-bottom, 0px))`);
  });
});
