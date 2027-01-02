import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
vi.mock('react-router', async (importOriginal) => ({
  // Spread, not replace: a factory mock IS the module, so every export it does
  // not name arrives as undefined — which is how useSearchParams became 'No
  // export is defined on the mock' the day a shared component started paging
  // through the URL.
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

import ChatsPage from '../ChatsPage';
import { DuncitLocalizationProvider } from '@duncit/app-settings';

// Identical document to the (unexported) query the component fires; MockedProvider
// matches by the printed AST so the text must match exactly.
const MY_CHAT_ROOMS = gql`
  query MyChatRooms {
    myChatRooms {
      id
      pod_title
      pod_date_time
      pod_end_date_time
      pod_attendees
      no_of_spots
      cover_url
      club_id
      super_category_id
      unread_count
      last_message_at
      last_message_preview
      last_message_type
      last_message_sender
    }
    superCategories: categories(filter: { level: SUPER }) {
      id
      slug
    }
  }
`;

const HOUR = 60 * 60 * 1000;
const now = Date.now();

const room = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  pod_title: `Pod ${id}`,
  pod_date_time: new Date(now - HOUR).toISOString(), // started an hour ago => LIVE
  pod_end_date_time: new Date(now + HOUR).toISOString(), // ends in an hour
  pod_attendees: ['a', 'b'],
  no_of_spots: 5,
  cover_url: null,
  club_id: 'c1',
  super_category_id: 's1',
  unread_count: 0,
  last_message_at: null,
  last_message_preview: null,
  last_message_type: null,
  last_message_sender: null,
  ...over,
});

const endedRoom = (id: string, over: Record<string, unknown> = {}) =>
  room(id, {
    pod_date_time: new Date(now - 3 * HOUR).toISOString(),
    pod_end_date_time: new Date(now - 2 * HOUR).toISOString(),
    ...over,
  });

const chatMock = (rooms: unknown[], supers: unknown[] = [{ id: 's1', slug: 'sports' }]) => ({
  request: { query: MY_CHAT_ROOMS },
  result: { data: { myChatRooms: rooms, superCategories: supers } },
});

const setup = (mocks: unknown[], ui: ReactElement) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter>
        <DuncitLocalizationProvider>
          {ui}
        </DuncitLocalizationProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

afterEach(() => {
  vi.clearAllMocks();
});

describe('ChatsPage', () => {
  it('shows the loading spinner before data resolves', () => {
    setup([chatMock([room('1')])], <ChatsPage />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows the error alert when the query fails', async () => {
    setup([{ request: { query: MY_CHAT_ROOMS }, error: new Error('boom') }], <ChatsPage />);
    expect(await screen.findByText('boom')).toBeInTheDocument();
  });

  it('renders one pod chat card per room', async () => {
    setup([chatMock([room('1'), room('2')])], <ChatsPage />);
    expect(await screen.findByText('Pod 1')).toBeInTheDocument();
    expect(screen.getByText('Pod 2')).toBeInTheDocument();
    expect(screen.getByTestId('chat-room-1')).toBeInTheDocument();
    expect(screen.getByTestId('chat-room-2')).toBeInTheDocument();
    // live chip + members count
    expect(screen.getAllByText('Live').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2/5 members').length).toBe(2);
  });

  it('previews each room’s last line, naming a photo, and invites the first one', async () => {
    const at = new Date(now).toISOString();
    setup(
      [
        chatMock([
          room('1', {
            last_message_at: at,
            last_message_preview: 'See you at 5!',
            last_message_type: 'TEXT',
            last_message_sender: 'Neha Verma',
          }),
          room('2', { last_message_at: at, last_message_type: 'IMAGE', last_message_sender: 'Rohan' }),
          room('3'),
        ]),
      ],
      <ChatsPage />,
    );
    expect(await screen.findByTestId('chat-room-last-1')).toHaveTextContent('Neha: See you at 5!');
    expect(screen.getByTestId('chat-room-last-2')).toHaveTextContent('Rohan: Photo');
    expect(screen.getByTestId('chat-room-last-3')).toHaveTextContent('No messages yet. Say hello!');
  });

  it('previews a club room’s last line with who wrote it', async () => {
    const clubRooms = {
      request: {
        query: gql`
          query MyClubChatRooms {
            myClubChatRooms {
              id
              club_name
              cover_url
              super_category_id
              last_message_at
              last_message_preview
              last_message_type
              last_message_sender
              unread_count
            }
            superCategories: categories(filter: { level: SUPER }) {
              id
              slug
            }
          }
        `,
      },
      result: {
        data: {
          myClubChatRooms: [
            {
              id: 'c1',
              club_name: 'Clay & Co',
              cover_url: null,
              super_category_id: 's1',
              last_message_at: new Date(now).toISOString(),
              last_message_preview: 'New batch open',
              last_message_type: 'TEXT',
              last_message_sender: 'Neha',
              unread_count: 0,
            },
          ],
          superCategories: [],
        },
      },
    };
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[clubRooms] as never}>
        <MemoryRouter initialEntries={['/chats?selectedtab_chats=CLUBS']}>
          <DuncitLocalizationProvider>
            <ChatsPage />
          </DuncitLocalizationProvider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(await screen.findByText('Club chat · Neha: New batch open')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('club-chat-room-c1'));
    expect(navigate).toHaveBeenCalledWith('/chats/club/c1');
  });

  it('shows an unread count on a room with unread lines and none on a read room', async () => {
    setup([chatMock([room('1', { unread_count: 120 }), room('2', { unread_count: 0 })])], <ChatsPage />);
    const badge = await screen.findByTestId('chat-room-1-unread');
    expect(badge).toHaveTextContent('99+');
    expect(badge).toHaveAccessibleName('120 unread messages');
    expect(screen.queryByTestId('chat-room-2-unread')).not.toBeInTheDocument();
  });

  it('opens the chat room when its card is pressed', async () => {
    setup([chatMock([room('1')])], <ChatsPage />);
    fireEvent.click(await screen.findByTestId('chat-room-1'));
    expect(navigate).toHaveBeenCalledWith('/chats/1');
  });

  it('renders the ACTIVE PODS strip on the ALL filter and navigates from an avatar', async () => {
    setup([chatMock([room('1')])], <ChatsPage />);
    await screen.findByText('Pod 1');
    expect(screen.getByText('ACTIVE PODS · 1')).toBeInTheDocument();
    // Each strip avatar is a button labelled with its pod's title.
    const avatar = screen.getByTestId('active-pods-strip-1');
    expect(avatar).toHaveAccessibleName('Pod 1');
    fireEvent.click(avatar);
    expect(navigate).toHaveBeenCalledWith('/chats/1');
  });

  it('navigates to the chat room from the active strip avatar', async () => {
    setup([chatMock([room('7')])], <ChatsPage />);
    await screen.findByText('Pod 7');
    // click the strip box (contains a Groups icon, parent Box has the onClick)
    const strip = screen.getByText('ACTIVE PODS · 1').closest('div');
    const avatarBox = strip?.querySelector('[class*="MuiAvatar-root"]')?.parentElement;
    fireEvent.click(avatarBox as Element);
    expect(navigate).toHaveBeenCalledWith('/chats/7');
  });

  it('filters by search term and shows the no-match empty state', async () => {
    setup([chatMock([room('1')])], <ChatsPage />);
    await screen.findByText('Pod 1');
    fireEvent.change(screen.getByPlaceholderText('Search chats by pod name'), {
      target: { value: 'zzz-none' },
    });
    expect(await screen.findByText('No chats match your filters.')).toBeInTheDocument();
  });

  it('filters to UPCOMING and PREVIOUS via the status chips', async () => {
    setup([chatMock([room('live'), endedRoom('past')])], <ChatsPage />);
    await screen.findByText('Pod live');
    expect(screen.getByText('Pod past')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Previous Pods'));
    await waitFor(() => expect(screen.queryByText('Pod live')).not.toBeInTheDocument());
    expect(screen.getByText('Pod past')).toBeInTheDocument();
    // Active strip hidden when not on ALL
    expect(screen.queryByText(/ACTIVE PODS/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Upcoming Pods'));
    await waitFor(() => expect(screen.queryByText('Pod past')).not.toBeInTheDocument());
    expect(screen.getByText('Pod live')).toBeInTheDocument();
  });

  it('shows the Clubs tab’s empty card when no club is joined', async () => {
    const clubRooms = {
      request: {
        query: gql`
          query MyClubChatRooms {
            myClubChatRooms {
              id
              club_name
              cover_url
              super_category_id
              last_message_at
              last_message_preview
              last_message_type
              last_message_sender
              unread_count
            }
            superCategories: categories(filter: { level: SUPER }) {
              id
              slug
            }
          }
        `,
      },
      result: { data: { myClubChatRooms: [], superCategories: [] } },
    };
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[clubRooms] as never}>
        <MemoryRouter initialEntries={['/chats?selectedtab_chats=CLUBS']}>
          <DuncitLocalizationProvider>
            <ChatsPage />
          </DuncitLocalizationProvider>
        </MemoryRouter>
      </MockedProvider>,
    );
    expect(await screen.findByTestId('club-chats-empty-title')).toBeInTheDocument();
    expect(screen.getByRole('status')).toContainElement(screen.getByTestId('club-chats-empty'));
  });

  it('shows the no-pods-joined empty state when there are no rooms', async () => {
    setup([chatMock([])], <ChatsPage />);
    expect(
      await screen.findByText(
        "You haven't joined any pods yet. Join or host a pod to start chatting with attendees.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('chats-empty-title')).toBeInTheDocument();
    // Nothing to list: no active strip and no room cards.
    expect(screen.queryByTestId('active-pods-strip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('chats-list')).not.toBeInTheDocument();
  });

  it('scopes rooms to the header super category slug', async () => {
    setup(
      [
        chatMock(
          [room('1', { super_category_id: 's1' }), room('2', { super_category_id: 's2' })],
          [
            { id: 's1', slug: 'sports' },
            { id: 's2', slug: 'pets' },
          ],
        ),
      ],
      <ChatsPage superCategorySlug="pets" />,
    );
    expect(await screen.findByText('Pod 2')).toBeInTheDocument();
    expect(screen.queryByText('Pod 1')).not.toBeInTheDocument();
  });

  it('renders fallback label when a room has no start time', async () => {
    setup([chatMock([room('1', { pod_date_time: null, pod_end_date_time: null })])], <ChatsPage />);
    expect(await screen.findByText('Pod chat')).toBeInTheDocument();
  });
});
