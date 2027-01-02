import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SearchPage from '../SearchPage';

const navigate = vi.fn();
const discovery = vi.fn();

vi.mock('react-router', async (actual) => ({
  ...(await actual<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));
vi.mock('../useSearchDiscovery', () => ({
  useSearchDiscovery: () => discovery(),
  useSearchCategories: () => ({ tree: [], groups: [], nameOf: () => 'Fitness' }),
}));
vi.mock('../../../hooks/useFollowedClubs', () => ({
  useFollowedClubs: () => ({ isFollowing: () => false, loading: false, toggle: vi.fn() }),
}));
vi.mock('../SearchBar', () => ({ default: () => null }));
vi.mock('../../home-page/PodCard', () => ({
  default: ({ pod, onOpen }: { pod: { pod_title: string }; onOpen: () => void }) => (
    <button type="button" onClick={onOpen}>
      {pod.pod_title}
    </button>
  ),
}));

const club = (id: string, name: string, pods: unknown[] = []) => ({
  club: { id, club_id: `${id}-slug`, club_name: name, club_feature_images_and_videos: [] },
  upcoming_pods: pods,
});
const pod = (id: string) => ({ id, pod_id: `${id}-slug`, club_slug: 'run-slug', pod_title: `Pod ${id}` });

const show = () =>
  render(
    <MemoryRouter>
      <SearchPage />
    </MemoryRouter>
  );

beforeEach(() => {
  navigate.mockReset();
  discovery.mockReturnValue({
    happening: [club('run', 'Run Club', [pod('p1'), pod('p2')])],
    moreClubs: [club('clay', 'Clay & Co')],
    loading: false,
    active: false,
    refetch: vi.fn(),
  });
});

describe('SearchPage before anything is typed', () => {
  it('shows each club’s next pod, then more clubs as rows, above the category tiles', () => {
    show();
    expect(screen.getByText('Pod p1')).toBeTruthy();
    expect(screen.queryByText('Pod p2')).toBeNull();
    const row = screen.getByTestId('search-browse-club-clay');
    expect(row.textContent).toContain('Clay & Co');
    expect(row.textContent).toContain('Fitness');
    expect(screen.getByTestId('category-actions')).toBeTruthy();

    fireEvent.click(screen.getByText('Pod p1'));
    expect(navigate).toHaveBeenLastCalledWith('/club/run-slug/pod/p1-slug');
    fireEvent.click(row);
    expect(navigate).toHaveBeenLastCalledWith('/club/clay-slug');
  });

  it('keeps only the category tiles when nothing is on', () => {
    discovery.mockReturnValue({ happening: [], moreClubs: [], loading: false, active: false, refetch: vi.fn() });
    show();
    expect(screen.queryByTestId('search-browse-happening')).toBeNull();
    expect(screen.queryByTestId('search-browse-more')).toBeNull();
    expect(screen.getByTestId('category-actions')).toBeTruthy();
  });
});
