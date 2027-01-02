import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import SavedItemsPage from '../../SavedItemsPage';

const unsave = vi.fn();
const pod = { id: 'p1', pod_id: 'run', club_slug: 'club', pod_title: 'Sunday Run', pod_images_and_videos: [] };

vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: { mySavedPods: [pod], categories: [] }, loading: false, refetch: vi.fn() }),
}));
vi.mock('../useUnsavePod', () => ({ useUnsavePod: () => ({ unsave, busyId: null, failed: true }) }));
vi.mock('../../../hooks/usePricing', () => ({ usePricing: () => ({ format: (n: number) => `₹${n}` }) }));

describe('SavedItemsPage', () => {
  it('removes a pod by its document id and shows a removal that failed', () => {
    render(
      <MemoryRouter>
        <SavedItemsPage />
      </MemoryRouter>
    );
    expect(screen.getByTestId('saved-items-body-unsave-error').textContent).toContain("Couldn't remove this pod");
    fireEvent.click(screen.getByTestId('saved-item-card-p1-unsave'));
    expect(unsave).toHaveBeenCalledWith('p1');
  });
});
