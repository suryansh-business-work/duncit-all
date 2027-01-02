import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChatRoomHeader from '../ChatRoomHeader';

const mount = (over: Partial<Parameters<typeof ChatRoomHeader>[0]> = {}) => {
  const props = { title: 'Weekend Ride', isClub: false, onBack: vi.fn(), onOpenPod: vi.fn(), ...over };
  render(<ChatRoomHeader {...props} />);
  return props;
};

describe('ChatRoomHeader', () => {
  it('shows the room’s initials, its name and what it is', () => {
    mount();
    expect(screen.getByText('WR')).toBeInTheDocument();
    expect(screen.getByText('Weekend Ride')).toBeInTheDocument();
    expect(screen.getByText('Pod chat · tap to open pod')).toBeInTheDocument();
    // The page's h1 wraps the tappable group name (a heading inside a button
    // would be flattened away by assistive tech).
    expect(screen.getByRole('heading', { level: 1 })).toContainElement(
      screen.getByRole('button', { name: 'Weekend Ride, Pod chat · tap to open pod' }),
    );
  });

  it('says a club room opens the club', () => {
    mount({ isClub: true });
    expect(screen.getByText('Club chat · tap to open club')).toBeInTheDocument();
  });

  it('falls back to "Chat" when no title is provided', () => {
    mount({ title: undefined });
    expect(screen.getByText('Chat')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  it('goes back, and opens the pod from its name', () => {
    const { onBack, onOpenPod } = mount();
    fireEvent.click(screen.getByTestId('chat-room-back'));
    fireEvent.click(screen.getByTestId('chat-room-open-pod'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onOpenPod).toHaveBeenCalledTimes(1);
  });
});
