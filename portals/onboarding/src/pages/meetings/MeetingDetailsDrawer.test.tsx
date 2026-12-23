import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import MeetingDetailsDrawer from './MeetingDetailsDrawer';
import type { OnboardingMeeting } from './queries';

// The section has its own suite in @duncit/notetaker; here only what the drawer hands it matters.
vi.mock('@duncit/notetaker', () => ({
  OnboardingMeetingNotetaker: (props: object) => <output data-testid="notetaker-section">{JSON.stringify(props)}</output>,
}));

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

  it('offers the note taker for the meeting, named after the person and with its own link', () => {
    renderDrawer({ ...guest, meeting_link: 'https://meet.google.com/abc-defg-hij' });
    expect(JSON.parse(screen.getByTestId('notetaker-section').textContent ?? '')).toEqual({
      meetingId: 'm1',
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      label: 'Asha Rao',
    });
  });

  it('names the note taker meeting by the request number when nobody is named', () => {
    renderDrawer({ ...guest, user_name: null, contact_name: null });
    expect(JSON.parse(screen.getByTestId('notetaker-section').textContent ?? '').label).toBe('DUN-FRL-000001');
    renderDrawer({ ...guest, id: 'm2', user_name: null, contact_name: null, request_no: null });
    expect(JSON.parse(screen.getAllByTestId('notetaker-section')[1].textContent ?? '').label).toBe('');
  });

  it('offers no note taker for a cancelled or denied meeting', () => {
    renderDrawer({ ...guest, status: 'CANCELLED' });
    expect(screen.queryByTestId('notetaker-section')).not.toBeInTheDocument();
  });

  it('renders nothing while no meeting is selected', () => {
    renderDrawer(null);
    expect(screen.queryByTestId('meeting-details')).not.toBeInTheDocument();
  });
});
