import { screen } from '@testing-library/react-native';

import { ChatRoomCard } from '@/components/chat/ChatRoomCard';
import { ClubChatRoomCard } from '@/components/chat/ClubChatRoomCard';
import { renderWithProviders } from '@/utils/test-utils';

const last = (over: Record<string, unknown> = {}) => ({
  last_message_at: '2026-12-01T10:00:00.000Z',
  last_message_preview: 'See you at 5!',
  last_message_type: 'TEXT',
  last_message_sender: 'Neha Verma',
  ...over,
});

const pod = (over: Record<string, unknown>) =>
  ({
    id: 'r1',
    pod_title: 'Coffee',
    pod_attendees: ['u1', 'u2'],
    cover_url: null,
    unread_count: 0,
    ...over,
  }) as never;

const club = (over: Record<string, unknown>) =>
  ({
    id: 'c1',
    club_name: 'Clay & Co',
    cover_url: null,
    unread_count: 0,
    ...over,
  }) as never;

describe('chat list last line', () => {
  it('shows who wrote a pod room’s newest message and what it said', () => {
    renderWithProviders(<ChatRoomCard room={pod(last())} onPress={jest.fn()} />);
    expect(screen.getByTestId('chat-room-last-r1')).toHaveTextContent('Neha: See you at 5!');
    expect(screen.getByText('2 members')).toBeOnTheScreen();
  });

  it('names a photo instead of leaving the line blank', () => {
    renderWithProviders(
      <ChatRoomCard
        room={pod(last({ last_message_type: 'IMAGE', last_message_preview: null }))}
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByTestId('chat-room-last-r1')).toHaveTextContent('Neha: Photo');
  });

  it('prefixes a club room’s line with Club chat', () => {
    renderWithProviders(
      <ClubChatRoomCard
        room={club(last({ last_message_preview: 'New batch open' }))}
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByText('Club chat · Neha: New batch open')).toBeOnTheScreen();
  });

  it('invites the first message in a silent club room', () => {
    renderWithProviders(
      <ClubChatRoomCard room={club({ last_message_at: null })} onPress={jest.fn()} />,
    );
    expect(screen.getByText('No messages yet. Say hello!')).toBeOnTheScreen();
  });
});
