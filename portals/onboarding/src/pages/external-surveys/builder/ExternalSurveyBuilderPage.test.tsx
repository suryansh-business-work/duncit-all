/**
 * The builder page around the form: loading, a failed or missing survey (with
 * Retry), creating (then landing on the new survey's edit page), saving and
 * publishing in one go, a publish the server refuses after the save landed,
 * a refused save, and editing an existing survey.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

// A save then a publish then a reload is several round trips; under coverage that outruns the 1 s default.
configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 30_000 });

const notifySuccess = vi.hoisted(() => vi.fn());

vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifySuccess,
}));

vi.mock('../../../components/image-drop-field/ImageDropField', () => ({
  default: ({ testId }: { testId?: string }) => <div data-testid={testId} />,
}));

import ExternalSurveyBuilderPage from './ExternalSurveyBuilderPage';
import { CREATE_EXTERNAL_SURVEY, EXTERNAL_SURVEY, SET_EXTERNAL_SURVEY_STATUS, UPDATE_EXTERNAL_SURVEY } from '../queries';

const detail = (over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalSurvey',
  id: 's1',
  code: 'abc123',
  url: 'https://duncit.com/survey/for-host/abc123',
  path: '/survey/for-host/abc123',
  title: 'Host feedback',
  description: '',
  audience: 'HOST',
  mode: 'UNAUTH',
  status: 'DRAFT',
  cover_image_url: null,
  thank_you_title: 'Thank you',
  thank_you_message: 'We read every answer.',
  cta_label: null,
  cta_url: null,
  show_progress: true,
  close_at: null,
  response_limit: null,
  updated_at: '2026-12-01T10:00:00.000Z',
  questions: [
    {
      __typename: 'ExternalSurveyQuestion',
      qid: 'q1',
      type: 'SHORT_TEXT',
      title: 'Your name',
      description: null,
      required: true,
      image_url: null,
      placeholder: null,
      min_value: null,
      max_value: null,
      scale_max: null,
      options: [],
    },
  ],
  ...over,
});

const any = () => true;

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const renderAt = (path: string, mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/surveys/external/new" element={<ExternalSurveyBuilderPage />} />
            <Route path="/surveys/external/:id/edit" element={<><ExternalSurveyBuilderPage /><Where /></>} />
          </Routes>
        </MemoryRouter>
      </LocalizationProvider>
    </MockedProvider>,
  );

const load = (id: string, survey: unknown): MockedResponse => ({ request: { query: EXTERNAL_SURVEY, variables: { id } }, result: { data: { externalSurvey: survey } } });

/** Types the least a new survey needs to pass the form's own rules. */
const fillNewSurvey = () => {
  fireEvent.change(screen.getByTestId('survey-title'), { target: { value: 'Venue feedback' } });
  fireEvent.click(screen.getByTestId('palette-SHORT_TEXT'));
  fireEvent.change(screen.getByTestId('question-title-0'), { target: { value: 'Your name' } });
};

beforeEach(() => {
  notifySuccess.mockReset();
});

describe('ExternalSurveyBuilderPage', () => {
  it('shows a spinner while an existing survey loads, then the form with its link', async () => {
    renderAt('/surveys/external/s1/edit', [load('s1', detail())]);
    expect(screen.getByRole('progressbar', { name: 'Loading survey' })).toBeInTheDocument();

    expect(await screen.findByRole('heading', { level: 1, name: 'Edit external survey' })).toBeInTheDocument();
    expect(screen.getByTestId('survey-title')).toHaveValue('Host feedback');
    expect(screen.getByTestId('survey-link')).toHaveValue('https://duncit.com/survey/for-host/abc123');
  });

  it('says the survey could not be loaded and Retry loads it again', async () => {
    renderAt('/surveys/external/s1/edit', [{ request: { query: EXTERNAL_SURVEY, variables: { id: 's1' } }, error: new Error('offline') }, load('s1', detail())]);
    expect(await screen.findByTestId('external-survey-load-error')).toHaveTextContent('The survey could not be loaded.');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('survey-title')).toHaveValue('Host feedback');
  });

  it('says when the survey does not exist', async () => {
    renderAt('/surveys/external/gone/edit', [load('gone', null)]);
    expect(await screen.findByTestId('external-survey-load-error')).toHaveTextContent('This survey does not exist or was deleted.');
  });

  it('creates a draft with the typed input and lands on its edit page', async () => {
    const created = detail({ id: 'new1', title: 'Venue feedback' });
    let sent: unknown;
    renderAt('/surveys/external/new', [
      {
        request: {
          query: CREATE_EXTERNAL_SURVEY,
          variables: (vars: unknown) => {
            sent = vars;
            return true;
          },
        },
        result: { data: { createExternalSurvey: created } },
      },
      load('new1', created),
    ]);
    fillNewSurvey();
    fireEvent.click(screen.getByTestId('survey-save'));

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/new1/edit'));
    expect(notifySuccess).toHaveBeenCalledWith('Survey saved');
    expect(sent).toMatchObject({ input: { title: 'Venue feedback', questions: [{ type: 'SHORT_TEXT', title: 'Your name', required: true }] } });
    expect(await screen.findByTestId('survey-link')).toHaveValue('https://duncit.com/survey/for-host/abc123');
  });

  it('saves and publishes in one go', async () => {
    const created = detail({ id: 'new2' });
    renderAt('/surveys/external/new', [
      { request: { query: CREATE_EXTERNAL_SURVEY, variables: any }, result: { data: { createExternalSurvey: created } } },
      {
        request: { query: SET_EXTERNAL_SURVEY_STATUS, variables: { id: 'new2', status: 'PUBLISHED' } },
        result: { data: { setExternalSurveyStatus: { __typename: 'ExternalSurvey', id: 'new2', status: 'PUBLISHED' } } },
      },
      load('new2', { ...created, status: 'PUBLISHED' }),
    ]);
    fillNewSurvey();
    fireEvent.click(screen.getByTestId('survey-publish'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Survey published'));
    expect(notifySuccess).toHaveBeenCalledWith('Survey saved');
    expect(await screen.findByText('Published')).toBeInTheDocument();
    expect(screen.queryByTestId('external-survey-error')).not.toBeInTheDocument();
  });

  it('keeps the saved draft and shows why publishing was refused', async () => {
    const created = detail({ id: 'new3' });
    renderAt('/surveys/external/new', [
      { request: { query: CREATE_EXTERNAL_SURVEY, variables: any }, result: { data: { createExternalSurvey: created } } },
      {
        request: { query: SET_EXTERNAL_SURVEY_STATUS, variables: { id: 'new3', status: 'PUBLISHED' } },
        result: { errors: [new GraphQLError('Add at least one question before publishing.', { extensions: { code: 'BAD_USER_INPUT' } })] },
      },
      load('new3', created),
    ]);
    fillNewSurvey();
    fireEvent.click(screen.getByTestId('survey-publish'));

    expect(await screen.findByTestId('external-survey-error')).toHaveTextContent('Add at least one question before publishing.');
    expect(notifySuccess).toHaveBeenCalledWith('Survey saved');
    expect(notifySuccess).not.toHaveBeenCalledWith('Survey published');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/new3/edit'));
  });

  it('shows the server refusal when the save itself fails, and stays on the new page', async () => {
    renderAt('/surveys/external/new', [
      {
        request: { query: CREATE_EXTERNAL_SURVEY, variables: any },
        result: { errors: [new GraphQLError('Invalid survey', { extensions: { code: 'BAD_USER_INPUT', errors: ['Title is too long'] } })] },
      },
    ]);
    fillNewSurvey();
    fireEvent.click(screen.getByTestId('survey-save'));

    expect(await screen.findByTestId('external-survey-error')).toHaveTextContent('Title is too long');
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
  });

  it('shows the fallback when the save answers with no survey', async () => {
    renderAt('/surveys/external/new', [{ request: { query: CREATE_EXTERNAL_SURVEY, variables: any }, result: { data: { createExternalSurvey: null } } }]);
    fillNewSurvey();
    fireEvent.click(screen.getByTestId('survey-save'));

    expect(await screen.findByTestId('external-survey-error')).toHaveTextContent('The survey could not be saved. Try again.');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('updates an existing survey in place', async () => {
    let sent: unknown;
    renderAt('/surveys/external/s1/edit', [
      load('s1', detail()),
      {
        request: {
          query: UPDATE_EXTERNAL_SURVEY,
          variables: (vars: unknown) => {
            sent = vars;
            return true;
          },
        },
        result: { data: { updateExternalSurvey: detail({ title: 'Host feedback 2026' }) } },
      },
    ]);
    const title = await screen.findByTestId('survey-title');
    fireEvent.change(title, { target: { value: 'Host feedback 2026' } });
    fireEvent.click(screen.getByTestId('survey-save'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Survey saved'));
    expect(sent).toMatchObject({ id: 's1', input: { title: 'Host feedback 2026', questions: [{ qid: 'q1' }] } });
    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/s1/edit');
    await waitFor(() => expect(screen.getByTestId('survey-title')).toHaveValue('Host feedback 2026'));
  });
});
