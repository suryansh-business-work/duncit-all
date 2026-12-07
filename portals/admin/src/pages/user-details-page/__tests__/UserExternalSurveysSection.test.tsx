import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import UserExternalSurveysSection, { USER_EXTERNAL_SURVEYS } from '../UserExternalSurveysSection';
import { renderWithProviders } from './testkit';

const USER_ID = 'u-ext-1';

const response = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalSurveyResponse',
  id,
  survey_title: 'Member feedback',
  audience: 'MEMBER',
  name: 'Riya Sharma',
  email: 'riya@example.com',
  email_verified: true,
  completed_at: '2026-12-05T10:00:00.000Z',
  created_at: '2026-12-05T09:59:00.000Z',
  duration_seconds: 40,
  answered_count: 1,
  question_count: 1,
  items: [{ __typename: 'ExternalSurveyAnswerItem', qid: 'q1', title: 'How likely are you to recommend Duncit?', type: 'NPS', answer: '9' }],
  ...over,
});

const mock = (answer: unknown[] | Error, delay = 0): MockedResponse => ({
  request: { query: USER_EXTERNAL_SURVEYS, variables: { user_id: USER_ID } },
  delay,
  ...(answer instanceof Error ? { error: answer } : { result: { data: { userExternalSurveyResponses: answer } } }),
});

const renderSection = (mocks: MockedResponse[]) => renderWithProviders(<UserExternalSurveysSection userId={USER_ID} />, { mocks });

describe('UserExternalSurveysSection', () => {
  it('is its own titled section with what it lists', () => {
    renderSection([mock([], 50)]);
    expect(screen.getByRole('region', { name: 'External surveys' })).toBeInTheDocument();
    expect(screen.getByText('Answers given on Duncit surveys with this account’s email, confirmed with a code. Newest first.')).toBeInTheDocument();
  });

  it('shows a spinner until the answers arrive', async () => {
    renderSection([mock([], 50)]);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(await screen.findByTestId('admin-user-external-surveys-empty')).toHaveTextContent('No verified survey answers for this account’s email yet.');
  });

  it('lists each verified response with its answers', async () => {
    renderSection([mock([response('r-1')])]);
    expect(await screen.findByTestId('admin-user-external-surveys')).toBeInTheDocument();
    expect(screen.getByText('Member feedback')).toBeInTheDocument();
    expect(screen.getByText('Members')).toBeInTheDocument();
    expect(screen.getByTestId('external-survey-facts-r-1')).toHaveTextContent('Took 40s · 1 of 1 answered');
    expect(screen.getByTestId('external-survey-answer-q1')).toHaveTextContent('9');
  });

  it('says why the read failed and reads again on Try again', async () => {
    renderSection([mock(new Error('Forbidden')), mock([response('r-2')])]);
    expect(await screen.findByTestId('admin-user-external-surveys-error')).toHaveTextContent('Forbidden');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('external-survey-r-2')).toBeInTheDocument();
  });

  it('keeps the error on screen when Try again fails too', async () => {
    renderSection([mock(new Error('Down')), mock(new Error('Still down'))]);
    await screen.findByTestId('admin-user-external-surveys-error');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Still down')).toBeInTheDocument();
  });
});
