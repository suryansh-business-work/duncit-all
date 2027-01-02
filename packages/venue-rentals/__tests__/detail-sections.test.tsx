/** A rental's detail: what was rented and how it stands, and the proofs on it. */
import type { RentalProof } from '@duncit/utils';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RentalProofsSection from '../src/bookings/detail/RentalProofsSection';
import RentalSummarySection from '../src/bookings/detail/RentalSummarySection';
import RentalTimelineSection from '../src/bookings/detail/RentalTimelineSection';
import { booking } from './support/booking-fixture';

describe('the rental summary', () => {
  it('shows the item, how it was charged and how it stands', () => {
    render(<RentalSummarySection booking={booking()} />);
    const section = screen.getByRole('region', { name: 'Rental' });

    expect(within(section).getByRole('img', { name: 'Racket' })).toHaveAttribute('src', 'https://img.test/racket.jpg');
    expect(section).toHaveTextContent('Returned');
    expect(section).toHaveTextContent('Closed automatically');
    expect(screen.getByTestId('rental-detail-summary-rate')).toHaveTextContent('₹50');
    expect(screen.getByTestId('rental-detail-summary-duration')).toHaveTextContent('₹50 × 3 hrs × 2 qty = ₹300');
    expect(screen.getByTestId('rental-detail-summary-booked-on')).toHaveTextContent('2026');
    // Not marked yet: a dash, never an empty or invented date.
    expect(screen.getByTestId('rental-detail-summary-closed-on')).toHaveTextContent('—');
  });

  it('draws no broken picture, and no automatic-close note, when there is neither', () => {
    render(<RentalSummarySection booking={booking({ image_url: '', auto_released: false, status: 'BOOKED' })} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText('Closed automatically')).not.toBeInTheDocument();
    expect(screen.getByText('Booked')).toBeInTheDocument();
  });
});

const proofs: RentalProof[] = [
  {
    note: 'Strings broken',
    image_urls: ['https://img.test/a.jpg', 'https://img.test/b.jpg'],
    added_by_name: 'Asha',
    added_by_role: 'VENUE',
    added_at: '2026-12-02T10:00:00.000Z',
  },
  {
    note: '',
    image_urls: ['https://img.test/c.jpg'],
    added_by_name: 'Dev',
    added_by_role: 'FINANCE',
    added_at: '2026-12-03T10:00:00.000Z',
  },
];

describe('the rental proofs', () => {
  it('says there are none and offers to add the first', () => {
    const onAdd = vi.fn();
    render(<RentalProofsSection proofs={[]} onAdd={onAdd} />);
    expect(screen.getByText('No proof added')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('rental-detail-add-proof'));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('lists who added each one, and numbers photos across the whole list', () => {
    render(<RentalProofsSection proofs={proofs} onAdd={vi.fn()} />);
    const [first, second] = screen.getAllByTestId('rental-detail-proof');

    expect(first).toHaveTextContent('Strings broken');
    expect(first).toHaveTextContent('Asha (Venue)');
    expect(second).toHaveTextContent('Dev (Finance)');
    expect(within(first).getByRole('button', { name: 'Proof photo 1.2' })).toBeInTheDocument();
    expect(within(second).getByRole('button', { name: 'Proof photo 2.1' })).toBeInTheDocument();
  });

  it('opens a thumbnail large and closes it again', async () => {
    render(<RentalProofsSection proofs={proofs} onAdd={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Proof photo 1.2' }));

    const dialog = screen.getByRole('dialog', { name: 'Proof photo 1.2' });
    expect(within(dialog).getByRole('img', { name: 'Proof photo 1.2' })).toHaveAttribute('src', 'https://img.test/b.jpg');

    fireEvent.click(screen.getByTestId('rental-proof-lightbox-close'));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a note on its own when a proof has no photo', () => {
    render(<RentalProofsSection proofs={[{ ...proofs[0], image_urls: [] }]} onAdd={vi.fn()} />);
    expect(screen.getByText('Strings broken')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Proof photo/ })).not.toBeInTheDocument();
  });
});

describe('the rental timeline', () => {
  it('marks every step with a dot, and says who did it and what it moved', () => {
    render(
      <RentalTimelineSection
        money={{ currency_symbol: '₹' }}
        events={[
          { type: 'BOOKED', at: '2026-12-01T10:00:00.000Z', actor_role: 'GUEST', actor_name: 'Riya', detail: '', amount: 300 },
          { type: 'RETURNED', at: '2026-12-02T10:00:00.000Z', actor_role: 'VENUE', actor_name: '', detail: 'All good', amount: null },
        ]}
      />
    );
    const steps = screen.getAllByTestId('rental-detail-event');
    expect(steps).toHaveLength(2);
    expect(screen.getAllByTestId('rental-detail-event-dot')).toHaveLength(2);
    expect(steps[0]).toHaveTextContent('Riya');
    expect(steps[0]).toHaveTextContent('₹300');
    expect(steps[1]).toHaveTextContent('All good');
    expect(steps[1]).not.toHaveTextContent('₹');
  });

  it('says when nothing is recorded yet', () => {
    render(<RentalTimelineSection money={{ currency_symbol: '₹' }} events={[]} />);
    expect(screen.queryByTestId('rental-detail-event-dot')).not.toBeInTheDocument();
    expect(screen.getByText('Nothing recorded yet')).toBeInTheDocument();
  });
});
