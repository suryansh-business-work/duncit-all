import { fireEvent, screen } from '@testing-library/react-native';

import { ClubBottomBar } from '../ClubBottomBar';
import { renderWithProviders } from '@/utils/test-utils';

const bar = (following: boolean, busy = false) => {
  const handlers = { onToggleFollow: jest.fn(), onOpenChat: jest.fn() };
  renderWithProviders(<ClubBottomBar following={following} busy={busy} {...handlers} />);
  return handlers;
};

describe('ClubBottomBar', () => {
  it('offers Join club, with no chat before joining', () => {
    const { onToggleFollow } = bar(false);
    expect(screen.getByTestId('club-follow')).toHaveTextContent(/Join Club/);
    expect(screen.queryByTestId('club-hero-chat')).toBeNull();
    fireEvent.press(screen.getByTestId('club-follow'));
    expect(onToggleFollow).toHaveBeenCalledTimes(1);
  });

  it('shows Joined and the club chat once in', () => {
    const { onOpenChat } = bar(true);
    expect(screen.getByTestId('club-follow')).toHaveTextContent(/Joined/);
    fireEvent.press(screen.getByTestId('club-hero-chat'));
    expect(onOpenChat).toHaveBeenCalledTimes(1);
  });

  it('reports the room it takes, so the page can clear it', () => {
    const onLayout = jest.fn();
    renderWithProviders(
      <ClubBottomBar
        following={false}
        busy={false}
        onToggleFollow={jest.fn()}
        onOpenChat={jest.fn()}
        onLayout={onLayout}
      />,
    );
    const event = { nativeEvent: { layout: { height: 88 } } };
    fireEvent(screen.getByTestId('club-bottom-bar'), 'layout', event);
    expect(onLayout).toHaveBeenCalledWith(event);
  });

  it('shows the join as busy while it saves', () => {
    bar(false, true);
    expect(screen.getByTestId('club-follow').props['aria-busy']).toBe(true);
    expect(screen.getByTestId('club-follow-spinner')).toBeOnTheScreen();
  });
});
