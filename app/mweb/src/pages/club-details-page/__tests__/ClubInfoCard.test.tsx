import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ClubInfoCard from '../ClubInfoCard';

const h = vi.hoisted(() => ({ useQuery: vi.fn() }));

vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: h.useQuery }));
vi.mock('../../../components/pod-details/PodAttendeesDialog', () => ({
  default: (p: { open: boolean; people: { user_id: string }[]; onClose: () => void }) =>
    p.open ? (
      <div data-testid="members-dialog" data-count={p.people.length}>
        <button data-testid="members-close" onClick={p.onClose} />
      </div>
    ) : null,
}));

const people = [
  { user_id: 'u1', full_name: 'Asha Rao', profile_photo: 'https://img/a.jpg' },
  { user_id: 'u2', full_name: '', profile_photo: null },
];

const card = (over: Partial<Parameters<typeof ClubInfoCard>[0]> = {}) =>
  render(<ClubInfoCard locality="Gomti Nagar" venueCount={2} memberIds={['u1', 'u2', 'u3']} friendIds={[]} {...over} />);

beforeEach(() => {
  vi.clearAllMocks();
  h.useQuery.mockReturnValue({ data: { publicUsersByIds: people } });
});

describe('ClubInfoCard', () => {
  it('says where the club meets and how many are in it', () => {
    card();
    expect(screen.getByTestId('club-info-place')).toHaveTextContent('Gomti Nagar');
    expect(screen.getByTestId('club-info-place')).toHaveTextContent('Meets at 2 venues');
    expect(screen.getByTestId('club-members')).toHaveTextContent('3 members');
    expect(screen.queryByTestId('club-friends-view-all')).not.toBeInTheDocument();
  });

  it('draws nothing for a club with no place and no members', () => {
    card({ locality: null, venueCount: 0, memberIds: [] });
    expect(screen.queryByTestId('club-info-card')).not.toBeInTheDocument();
  });

  it('keeps only the rows it has something to say on', () => {
    const first = card({ locality: null, venueCount: 1, memberIds: [] });
    expect(screen.getByTestId('club-info-place')).toHaveTextContent('Meets at 1 venue');
    expect(screen.queryByTestId('club-info-people')).not.toBeInTheDocument();
    first.unmount();
    card({ locality: null, venueCount: 0, memberIds: ['u1'] });
    expect(screen.queryByTestId('club-info-place')).not.toBeInTheDocument();
    expect(screen.getByTestId('club-members')).toHaveTextContent('1 member');
  });

  it('opens and closes the member list from the faces and from See all', () => {
    h.useQuery.mockReturnValue({ data: undefined });
    card();
    for (const id of ['club-members-view-all', 'club-members-header-action']) {
      fireEvent.click(screen.getByTestId(id));
      expect(screen.getByTestId('members-dialog')).toHaveAttribute('data-count', '3');
      fireEvent.click(screen.getByTestId('members-close'));
      expect(screen.queryByTestId('members-dialog')).not.toBeInTheDocument();
    }
  });

  it('counts the friends and names them in their own list', async () => {
    card({ friendIds: ['u1', 'u2'] });
    const friends = screen.getByTestId('club-friends-view-all');
    expect(friends).toHaveTextContent('2 friends');
    fireEvent.click(friends);
    expect(screen.getByTestId('club-friend-u1')).toHaveTextContent('Asha Rao');
    expect(screen.getByTestId('club-friend-u2')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('club-friends-dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('club-friend-u1')).not.toBeInTheDocument());
  });
});
