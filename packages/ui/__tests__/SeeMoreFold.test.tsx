import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SeeMoreFold } from '../src/stat-card';

const open = () =>
  render(
    <SeeMoreFold more={<p>Booked slots 7</p>} moreLabel="See more" lessLabel="See less" testId="fold-toggle">
      <p>Pending requests 3</p>
    </SeeMoreFold>,
  );

const toggle = () => screen.getByTestId('fold-toggle');
const fold = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '');

describe('SeeMoreFold', () => {
  it('always shows the key part, and starts with the rest folded away', () => {
    open();
    expect(screen.getByText('Pending requests 3')).toBeInTheDocument();
    expect(toggle()).toHaveTextContent('See more');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(fold()).toHaveClass('MuiCollapse-hidden');
    // The folded part stays mounted, inside the region the toggle names.
    expect(fold()).toContainElement(screen.getByText('Booked slots 7'));
    expect(fold()).not.toContainElement(screen.getByText('Pending requests 3'));
  });

  it('opens on a click, says so, and folds again on the next', async () => {
    open();
    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('See less');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(fold()).not.toHaveClass('MuiCollapse-hidden'));

    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('See more');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(fold()).toHaveClass('MuiCollapse-hidden'));
  });

  it('is a real button, so the keyboard reaches it', () => {
    open();
    toggle().focus();
    expect(toggle()).toHaveFocus();
    expect(toggle().tagName).toBe('BUTTON');
  });

  it('puts the chevron after the words, or ahead of them when centred', () => {
    const { unmount } = open();
    expect(toggle().querySelector('.MuiButton-endIcon')).not.toBeNull();
    expect(toggle().querySelector('.MuiButton-startIcon')).toBeNull();
    unmount();

    render(
      <SeeMoreFold centered more={<p>x</p>} moreLabel="See more" lessLabel="See less" testId="fold-toggle">
        <p>y</p>
      </SeeMoreFold>,
    );
    expect(toggle().querySelector('.MuiButton-startIcon')).not.toBeNull();
    expect(toggle().querySelector('.MuiButton-endIcon')).toBeNull();
  });
});
