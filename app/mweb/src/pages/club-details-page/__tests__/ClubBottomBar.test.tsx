import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ClubBottomBar from '../ClubBottomBar';

const bar = (following: boolean) => {
  const handlers = { onToggleFollow: vi.fn(), onOpenChat: vi.fn() };
  render(<ClubBottomBar following={following} {...handlers} />);
  return handlers;
};

describe('ClubBottomBar', () => {
  it('offers Join club, with no chat before joining', () => {
    const { onToggleFollow } = bar(false);
    const join = screen.getByTestId('club-follow');
    expect(join).toHaveTextContent('Join');
    expect(join).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('club-hero-chat')).not.toBeInTheDocument();
    fireEvent.click(join);
    expect(onToggleFollow).toHaveBeenCalledTimes(1);
  });

  it('shows Joined and the club chat once in', () => {
    const { onOpenChat } = bar(true);
    expect(screen.getByTestId('club-follow')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('club-hero-chat'));
    expect(onOpenChat).toHaveBeenCalledTimes(1);
  });
});
