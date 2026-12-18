import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The review of one venue. The summary, the settings and the plan choice have their own specs; here they show what they were given. */
const session = vi.hoisted(() => ({ user: null as { roles: string[] } | null }));

vi.mock('@duncit/user-context', async (original) => ({ ...(await original<typeof import('@duncit/user-context')>()), useUserData: () => session }));
vi.mock('./VenueReviewSummary', () => ({ default: () => <div data-testid="summary" /> }));
vi.mock('./VenueSettingsPanels', () => ({ default: () => <div data-testid="settings" /> }));
vi.mock('@duncit/venue-smart/plans', () => ({
  VenuePlanChooser: ({ venueId, canRecord }: { venueId: string; canRecord: boolean }) => <div data-testid="plan-chooser" data-venue={venueId} data-record={String(canRecord)} />,
}));

import VenueReviewDialog from './VenueReviewDialog';

const mount = (active: unknown, notes = '') => {
  const on = { setNotes: vi.fn(), setTagsText: vi.fn(), onClose: vi.fn(), onApprove: vi.fn(), onReject: vi.fn(), onSaved: vi.fn() };
  render(<VenueReviewDialog active={active} notes={notes} tagsText="" {...on} />);
  return on;
};

beforeEach(() => {
  session.user = { roles: ['ONBOARDING_MANAGER'] };
});

describe('VenueReviewDialog', () => {
  it('lets staff choose the venue’s plan while they review it, and the onboarding manager record its payment', () => {
    mount({ id: 'v-1', venue_name: 'Cafe Chaupal', status: 'SUBMITTED' });
    expect(screen.getByTestId('venue-review-name')).toHaveTextContent('Cafe Chaupal');
    expect(screen.getByTestId('plan-chooser')).toHaveAttribute('data-venue', 'v-1');
    expect(screen.getByTestId('plan-chooser')).toHaveAttribute('data-record', 'true');
  });

  it('keeps recording money from everyone else', () => {
    session.user = null;
    mount({ id: 'v-1', status: '' });
    expect(screen.getByTestId('venue-review-name')).toHaveTextContent('Venue');
    expect(screen.getByTestId('plan-chooser')).toHaveAttribute('data-record', 'false');
  });

  it('reads no plan while no venue is open', () => {
    mount(null);
    expect(screen.queryByTestId('plan-chooser')).toBeNull();
  });

  it('approves at once, and rejects only with a reason', () => {
    const on = mount({ id: 'v-1', venue_name: 'Cafe', status: 'SUBMITTED' }, '  ');
    expect(screen.getByTestId('venue-review-reject')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(on.onApprove).toHaveBeenCalledTimes(1);
    const [notes, tags] = screen.getAllByRole('textbox');
    fireEvent.change(notes, { target: { value: 'No parking' } });
    fireEvent.change(tags, { target: { value: 'cafe' } });
    expect(on.setNotes).toHaveBeenCalledWith('No parking');
    expect(on.setTagsText).toHaveBeenCalledWith('cafe');
  });
});
