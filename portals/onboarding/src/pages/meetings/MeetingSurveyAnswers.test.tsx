import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { USER_SURVEY_RESPONSES } from '../../components/survey-answers';
import MeetingSurveyAnswers from './MeetingSurveyAnswers';
import type { OnboardingMeeting } from './queries';

const base: OnboardingMeeting = {
  id: 'm1',
  kind: 'FREELANCER',
  requested_at: '2026-12-08T05:30:00.000Z',
  status: 'REQUESTED',
};

const accountMock = [
  {
    request: { query: USER_SURVEY_RESPONSES, variables: { user_id: 'u1' } },
    result: {
      data: {
        userSurveyResponses: [
          { kind: 'FREELANCER', title: 'Freelancer', items: [{ label: 'Your craft', answer: 'Photography' }] },
        ],
      },
    },
  },
];

const renderWith = (meeting: OnboardingMeeting) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={accountMock}>
      <MeetingSurveyAnswers meeting={meeting} />
    </MockedProvider>,
  );

describe('MeetingSurveyAnswers', () => {
  it("shows a guest's snapshotted answers without asking the server", () => {
    renderWith({
      ...base,
      is_guest: true,
      guest_survey_answers: [{ qid: 'q1', label: 'Your craft', answer: 'Calligraphy' }],
    });
    expect(screen.getByText('Calligraphy')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says nothing is on file for a guest who answered no survey', () => {
    renderWith({ ...base, is_guest: true, guest_survey_answers: null });
    expect(screen.getByText('No survey answers on file.')).toBeInTheDocument();
  });

  it("reads an account-backed applicant's own responses", async () => {
    renderWith({ ...base, user_id: 'u1', is_guest: false });
    expect(await screen.findByText('Photography')).toBeInTheDocument();
  });

  it('renders nothing for a row with neither an account nor guest answers', () => {
    const { container } = renderWith({ ...base, user_id: null, is_guest: false });
    expect(container).toBeEmptyDOMElement();
  });
});
