import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import MeetingDetailsDrawer from './MeetingDetailsDrawer';
import type { OnboardingMeeting } from './queries';

const guest: OnboardingMeeting = {
  id: 'm1',
  request_no: 'DUN-FRL-000001',
  kind: 'FREELANCER',
  user_id: null,
  user_name: 'Asha Rao',
  user_email: 'asha@example.com',
  contact_phone: '+91 9876543210',
  requested_at: '2026-12-08T05:30:00.000Z',
  status: 'REQUESTED',
  source: 'WEBSITE',
  is_guest: true,
  guest_survey_answers: [{ qid: 'q1', label: 'What do you offer?', answer: 'Event photography' }],
};

const renderDrawer = (meeting: OnboardingMeeting | null) =>
  render(
    <MockedProvider mocks={[]}>
      <MeetingDetailsDrawer meeting={meeting} onClose={vi.fn()} onEdit={vi.fn()} onCancel={vi.fn()} />
    </MockedProvider>,
  );

describe('MeetingDetailsDrawer', () => {
  it('names a freelancer meeting by its localized kind', () => {
    renderDrawer(guest);
    const details = screen.getByTestId('meeting-details');
    expect(within(details).getByText('Freelancer meeting')).toBeInTheDocument();
    expect(screen.getByTestId('meeting-details-title')).toHaveTextContent('Asha Rao');
  });

  it("flags a website guest and lists the answers they gave on the booking", () => {
    renderDrawer(guest);
    expect(screen.getByTestId('meeting-source-chip')).toHaveTextContent('Website guest');
    expect(screen.getByText('What do you offer?')).toBeInTheDocument();
    expect(screen.getByText('Event photography')).toBeInTheDocument();
  });

  it('carries no source chip for an in-app request', () => {
    renderDrawer({ ...guest, source: 'APP', is_guest: false, user_id: 'u1', guest_survey_answers: [] });
    expect(screen.queryByTestId('meeting-source-chip')).not.toBeInTheDocument();
  });

  it('renders nothing while no meeting is selected', () => {
    renderDrawer(null);
    expect(screen.queryByTestId('meeting-details')).not.toBeInTheDocument();
  });
});
