import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ClubPodsScheduleSection from '../ClubPodsScheduleSection';

vi.mock('../../../hooks/usePricing', () => ({
  usePricing: () => ({ format: (value: number) => `₹${value}` }),
}));

const DAY = 24 * 60 * 60 * 1000;
const pod = (id: string, offset: number, more: object = {}) => ({
  id,
  pod_id: `POD-${id}`,
  pod_title: `Run ${id}`,
  pod_type: 'PAID',
  pod_amount: 250,
  pod_date_time: new Date(Date.now() + offset).toISOString(),
  pod_images_and_videos: [],
  ...more,
});

describe('ClubPodsScheduleSection', () => {
  it('lists a pod as a row with its price and area, and opens it', () => {
    const onOpen = vi.fn();
    render(<ClubPodsScheduleSection pods={[pod('a', 5 * DAY, { locality: 'Indiranagar' })]} onOpen={onOpen} />);
    const row = screen.getByTestId('pod-card-POD-a');
    expect(row).toHaveTextContent('Run a');
    expect(row).toHaveTextContent('₹250 · Indiranagar');
    expect(row).toHaveAccessibleName(/Run a.*Indiranagar$/);
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('groups by when the pod is, leaving empty groups out', () => {
    render(<ClubPodsScheduleSection pods={[pod('old', -5 * DAY)]} onOpen={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Previous' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Upcoming' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Happening soon' })).not.toBeInTheDocument();
  });

  it('shows three of a group until See all is pressed', () => {
    const pods = ['a', 'b', 'c', 'd'].map((id, index) => pod(id, (5 + index) * DAY));
    render(<ClubPodsScheduleSection pods={pods} onOpen={vi.fn()} />);
    expect(screen.queryByTestId('pod-card-POD-d')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See all' }));
    expect(screen.getByTestId('pod-card-POD-d')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See all' })).not.toBeInTheDocument();
  });

  it('says so when the club has no pods', () => {
    render(<ClubPodsScheduleSection pods={[]} onOpen={vi.fn()} />);
    expect(screen.getByTestId('club-no-pods')).toBeInTheDocument();
  });
});
