import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SavedItemCard from '../SavedItemCard';
import type { SavedPod } from '../queries';

vi.mock('../../../hooks/usePricing', () => ({ usePricing: () => ({ format: (n: number) => `₹${n}` }) }));

const pod = (over: Partial<SavedPod>) =>
  ({
    id: 'p1',
    pod_title: 'Sunday Run',
    pod_description: 'Easy 5k',
    pod_type: 'FREE',
    pod_amount: 0,
    pod_date_time: '2026-07-04T06:00:00.000Z',
    zone_name: 'Indiranagar',
    pod_images_and_videos: [],
    ...over,
  }) as unknown as SavedPod;

describe('SavedItemCard', () => {
  it('shows a price for a free pod whose guests pay at the venue', () => {
    render(<SavedItemCard pod={pod({ mandatory_charges_total: 200 })} onOpen={vi.fn()} />);
    expect(screen.getByText('₹200 at venue')).toBeInTheDocument();
  });

  it('prices a paid pod, shows its cover and opens it', () => {
    const onOpen = vi.fn();
    const paid = pod({ pod_type: 'PAID', pod_amount: 250, pod_images_and_videos: [{ url: 'https://img/c.jpg', type: 'IMAGE' }] } as never);
    render(<SavedItemCard pod={paid} onOpen={onOpen} />);
    expect(screen.getByText('₹250')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('saved-item-card-p1-action'));
    expect(onOpen).toHaveBeenCalledWith(paid);
  });

  it('shows no price chip for a pod with nothing to pay, and says when the date is missing', () => {
    render(<SavedItemCard pod={pod({ pod_date_time: null, zone_name: null } as never)} onOpen={vi.fn()} />);
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.getByText('Date pending')).toBeInTheDocument();
  });
});
