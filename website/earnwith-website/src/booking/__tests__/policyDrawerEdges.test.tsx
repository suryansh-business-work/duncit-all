// @vitest-environment jsdom
import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PolicyDrawer } from '../policies/PolicyDrawer';
import { useDrawerFocus } from '../policies/useDrawerFocus';
import { copy, POLICIES } from '@duncit/earn-meeting/testing';

afterEach(() => {
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('PolicyDrawer edge cases', () => {
  it('opens with an empty heading and no text when the policy it was asked for is gone', () => {
    render(<PolicyDrawer mode={{ kind: 'one', id: 'removed' }} policies={POLICIES} copy={copy} onAccept={vi.fn()} onDeny={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('');
    expect(dialog.querySelectorAll('section')).toHaveLength(0);
  });
});

/** A drawer panel with nothing focusable inside: Tab has nowhere to go and is left alone. */
function EmptyPanel({ onClose }: Readonly<{ onClose: () => void }>) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDrawerFocus(ref, onClose);
  return <div ref={ref} data-testid="panel" />;
}

describe('useDrawerFocus edge cases', () => {
  it('leaves Tab to the browser when the panel has nothing to focus, and still closes on Escape', () => {
    const onClose = vi.fn();
    render(<EmptyPanel onClose={onClose} />);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not try to hand focus back when it was opened from something that is not an HTML element', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('tabindex', '0');
    document.body.appendChild(svg);
    svg.focus();
    expect(document.activeElement).toBe(svg);

    const { unmount } = render(<EmptyPanel onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(svg);
  });
});
