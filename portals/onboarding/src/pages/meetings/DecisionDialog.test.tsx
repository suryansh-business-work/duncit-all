import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import DecisionDialog from './DecisionDialog';
import type { OnboardingMeeting } from './queries';

const done: OnboardingMeeting = {
  id: 'm1',
  kind: 'HOST',
  user_id: null,
  user_name: 'Asha Rao',
  user_email: 'asha@example.com',
  requested_at: '2026-12-08T05:30:00.000Z',
  status: 'DONE',
  source: 'WEBSITE',
  is_guest: true,
  guest_survey_answers: [{ qid: 'q1', label: 'How often will you host?', answer: 'Weekly' }],
};

const renderDialog = (meeting: OnboardingMeeting) =>
  render(
    <MockedProvider mocks={[]}>
      <DecisionDialog meeting={meeting} onClose={vi.fn()} onDecided={vi.fn()} />
    </MockedProvider>,
  );

describe('DecisionDialog', () => {
  it('tells staff a guest needs an account under the verified email before approval', () => {
    renderDialog(done);
    expect(screen.getByTestId('meeting-decision-guest-hint')).toHaveTextContent('asha@example.com');
    expect(screen.getByText('Weekly')).toBeInTheDocument();
  });

  it('falls back to a dash when a guest row carries no email', () => {
    renderDialog({ ...done, user_email: null });
    expect(screen.getByTestId('meeting-decision-guest-hint')).toHaveTextContent('registered with —');
  });

  it('shows no guest hint for an account-backed meeting', () => {
    renderDialog({ ...done, is_guest: false, source: 'APP', user_id: null, guest_survey_answers: [] });
    expect(screen.queryByTestId('meeting-decision-guest-hint')).not.toBeInTheDocument();
  });
});
