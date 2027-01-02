import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ClubHostRow } from '@duncit/club-hosts';
import ClubHostRowCard from '../ClubHostRowCard';

const host = (over: Partial<ClubHostRow> = {}): ClubHostRow => ({
  user_id: 'h1',
  name: 'Meera Nair',
  photo_url: null,
  phone: '+91 98765 43210',
  whatsapp: null,
  email: 'meera@example.com',
  last_pod_at: null,
  completed_this_month: 6,
  upcoming_count: 2,
  monthly_target: 8,
  score: 75,
  is_inactive: false,
  engagement_status_key: 'ACTIVE',
  engagement_status_label: 'Active',
  ...over,
});

/** One host on the phone list: the same facts the Partners console's hosts table row shows. */
describe('ClubHostRowCard', () => {
  it('shows who the host is, how to reach them, the month, the score and the engagement status', () => {
    render(<ClubHostRowCard host={host()} onOpen={vi.fn()} />);
    const row = screen.getByTestId('club-host-row-h1');
    expect(within(row).getByText('Meera Nair')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(within(row).getByTestId('club-host-contact-h1-phone')).toHaveAttribute('href', 'tel:+919876543210');
    expect(within(row).queryByTestId('club-host-contact-h1-whatsapp')).toBeNull();
    expect(within(row).getByTestId('club-host-row-h1-last-pod')).toHaveTextContent('No pod yetLast pod');
    expect(within(row).getByTestId('club-host-row-h1-month')).toHaveTextContent('6 / 8This month');
    expect(within(row).getByTestId('club-host-row-h1-upcoming')).toHaveTextContent('2Upcoming');
    expect(within(row).getByRole('progressbar', { name: 'Performance score 75 percent' })).toBeInTheDocument();
    expect(within(row).queryByText('Inactive')).toBeNull();
  });

  it('marks an inactive host and opens their page from the row', () => {
    const onOpen = vi.fn();
    const quiet = host({ is_inactive: true });
    render(<ClubHostRowCard host={quiet} onOpen={onOpen} />);
    expect(screen.getByTestId('club-host-inactive-h1')).toHaveTextContent('Inactive');
    fireEvent.click(screen.getByTestId('club-host-row-h1-open'));
    expect(onOpen).toHaveBeenCalledWith(quiet);
  });
});
