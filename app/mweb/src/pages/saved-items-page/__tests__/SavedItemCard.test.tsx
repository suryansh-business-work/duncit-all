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

const show = (saved: SavedPod, spies: { onOpen?: () => void; onUnsave?: () => void } = {}, busy = false) =>
  render(
    <SavedItemCard pod={saved} onOpen={spies.onOpen ?? vi.fn()} onUnsave={spies.onUnsave ?? vi.fn()} busy={busy} />
  );

const row = () => screen.getByTestId('saved-item-card-p1').textContent;

describe('SavedItemCard', () => {
  it('shows a price for a free pod whose guests pay at the venue', () => {
    show(pod({ mandatory_charges_total: 200 }));
    expect(row()).toContain('Indiranagar · ₹200 at venue');
  });

  it('prices a paid pod, keeps its description and seats, and opens it', () => {
    const onOpen = vi.fn();
    const paid = pod({
      pod_type: 'PAID',
      pod_amount: 250,
      no_of_spots: 8,
      seats_taken: 3,
      pod_end_date_time: '2099-07-04T08:00:00.000Z',
      pod_date_time: '2099-07-04T06:00:00.000Z',
      pod_images_and_videos: [{ url: 'https://img/c.jpg', type: 'IMAGE' }],
    } as never);
    show(paid, { onOpen });
    expect(row()).toContain('Easy 5k');
    expect(row()).toContain('₹250 · 5 spots left · 3 joining now');
    fireEvent.click(screen.getByTestId('saved-item-card-p1-action'));
    expect(onOpen).toHaveBeenCalledWith(paid);
  });

  it('keeps the venue beside the area', () => {
    show(pod({ place_label: 'Cubbon Park', place_detail: 'Gate 2' }));
    expect(row()).toContain('Cubbon Park · Gate 2 · Indiranagar · Free');
  });

  it('says Free, and says when the date is missing', () => {
    show(pod({ pod_date_time: null, zone_name: null, pod_description: '' } as never));
    expect(row()).toContain('Date pending · Free');
    expect(row()).not.toContain('₹');
  });

  it('removes a pod from its bookmark without opening it, once at a time', () => {
    const onOpen = vi.fn();
    const onUnsave = vi.fn();
    const saved = pod({});
    show(saved, { onOpen, onUnsave });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sunday Run from saved' }));
    expect(onUnsave).toHaveBeenCalledWith(saved);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('cannot be removed twice while the first tap is in flight', () => {
    show(pod({}), {}, true);
    expect(screen.getByTestId('saved-item-card-p1-unsave')).toBeDisabled();
  });
});
