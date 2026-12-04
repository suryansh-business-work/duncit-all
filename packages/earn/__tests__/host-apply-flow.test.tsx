/**
 * The Host apply flow mWeb and the Partners portal both render at /host/apply:
 * pick a category the host does not hold yet, answer its survey when it has
 * one, and submit a Host Request. Each surface supplies where Back / Okay go,
 * how an error is shown and how a step change scrolls — asserted here through
 * the callbacks the flow is handed.
 */
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { HostApplyFlow } from '../src/host-apply/HostApplyFlow';
import {
  ACTIVE_SURVEY_FOR,
  MY_HOST_TAKEN_CATEGORY_IDS,
  SUBMIT_HOST_REQUEST,
  type ActiveSurvey,
  type SubmitHostRequestInput,
} from '../src/host-apply/queries';
import { hostRequestInput, surveyFrom } from '../src/host-apply/useHostApplyFlow';
import { SUPERS, catMock, makeSurvey, openAndPick, q, renderWithApollo, settle, t } from './host-apply-test-utils';

/** Apparel (s2) is a leaf: no categories under it, so it can be submitted alone. */
const LEAF_SCOPE = { super_category_id: 's2', category_id: '', sub_category_id: '' };

const takenMocks = (ids: string[]): MockedResponse[] =>
  Array.from({ length: 2 }, () => ({
    request: { query: MY_HOST_TAKEN_CATEGORY_IDS },
    result: { data: { myHostTakenCategoryIds: ids } },
  }));

const surveyMock = (activeSurveyFor: ActiveSurvey | null): MockedResponse => ({
  request: { query: ACTIVE_SURVEY_FOR, variables: { kind: 'HOST', ...LEAF_SCOPE } },
  result: { data: { activeSurveyFor } },
});

const submitInput = (over: Partial<SubmitHostRequestInput> = {}): SubmitHostRequestInput => ({
  super_category_id: 's2',
  category_id: null,
  sub_category_id: null,
  survey_id: null,
  answers: [],
  ...over,
});

const submitMock = (input: SubmitHostRequestInput, error?: Error): MockedResponse => ({
  request: { query: SUBMIT_HOST_REQUEST, variables: { input } },
  ...(error
    ? { error }
    : {
        result: {
          data: { submitHostRequest: { id: 'hr-1', request_no: 'DUN-HR-1001', status: 'REQUESTED', __typename: 'HostRequest' } },
        },
      }),
});

const baseMocks = (taken: string[] = []) => [...takenMocks(taken), ...catMock('SUPER', null, SUPERS), ...catMock('CATEGORY', 's2', [])];

const renderFlow = (mocks: readonly MockedResponse[]) => {
  const props = { onExit: vi.fn(), onError: vi.fn(), onStepChange: vi.fn() };
  renderWithApollo(<HostApplyFlow t={t} logo={<div data-testid="surface-logo" />} {...props} />, mocks);
  return props;
};

const pickLeafAndContinue = async () => {
  await openAndPick('Super Category *', 'Apparel');
  await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Category *' })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('HostApplyFlow', () => {
  it('opens on the category step under "Host a new category", with the surface logo and Back', () => {
    const { onExit } = renderFlow(baseMocks());
    expect(screen.getByRole('heading', { level: 1, name: 'Host a new category' })).toBeInTheDocument();
    expect(screen.getByTestId('surface-logo')).toBeInTheDocument();
    expect(screen.getByTestId('category-step')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('greys out the categories the host already holds or has pending', async () => {
    renderFlow(baseMocks(['s1']));
    await settle();
    const input = screen.getByRole('combobox', { name: 'Super Category *' });
    fireEvent.mouseDown(input);
    fireEvent.click(input);
    expect(await screen.findByRole('option', { name: 'Food' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: 'Apparel' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('submits straight away when the category has no survey, then Okay leaves the flow', async () => {
    const { onExit, onError, onStepChange } = renderFlow([...baseMocks(), surveyMock(null), submitMock(submitInput())]);
    await pickLeafAndContinue();

    expect(await screen.findByTestId('host-request-success')).toHaveTextContent('Your Request Has Been Submitted');
    // The success screen carries its own title, so the page heading steps aside.
    expect(screen.queryByRole('heading', { name: 'Host a new category' })).toBeNull();
    expect(onStepChange).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Okay' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('asks the category’s survey under its title and sends the answers with the request', async () => {
    const survey = makeSurvey([q({ qid: 'exp', type: 'TEXT', label: 'Your experience', required: true })], 'Fashion host survey');
    const { onError, onStepChange } = renderFlow([
      ...baseMocks(),
      surveyMock(survey),
      submitMock(submitInput({ survey_id: 'survey-1', answers: [{ qid: 'exp', value: '5 years', values: [] }] })),
    ]);
    await pickLeafAndContinue();

    expect(await screen.findByRole('heading', { level: 1, name: 'Fashion host survey' })).toBeInTheDocument();
    expect(onStepChange).toHaveBeenCalledTimes(1);

    // Required answers are enforced before anything is sent.
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByTestId('survey-stepper-error')).toHaveTextContent('This field is required: Your experience');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '5 years' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByTestId('host-request-success')).toBeInTheDocument();
    expect(onStepChange).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps "Host a new category" as the heading for an untitled survey', async () => {
    renderFlow([...baseMocks(), surveyMock(makeSurvey([q({ qid: 'exp', type: 'TEXT', label: 'Experience' })], ''))]);
    await pickLeafAndContinue();
    expect(await screen.findByTestId('survey-stepper')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Host a new category' })).toBeInTheDocument();
  });

  it('shows the server’s reason when the request is refused and stays on the step', async () => {
    const { onError } = renderFlow([
      ...baseMocks(),
      surveyMock(null),
      submitMock(submitInput(), new Error('You already have a request in process.')),
    ]);
    await pickLeafAndContinue();

    await waitFor(() => expect(onError).toHaveBeenCalledWith('You already have a request in process.'));
    expect(screen.queryByTestId('host-request-success')).toBeNull();
    // The picker is usable again for another try.
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('falls back to the shared failure copy when the error carries no message', async () => {
    const { onError } = renderFlow([...baseMocks(), surveyMock(null), submitMock(submitInput(), new Error(''))]);
    await pickLeafAndContinue();
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Could not submit your request — please try again.'));
  });

  it('reports a failed survey lookup instead of leaving the button spinning', async () => {
    const { onError } = renderFlow([
      ...baseMocks(),
      {
        request: { query: ACTIVE_SURVEY_FOR, variables: { kind: 'HOST', ...LEAF_SCOPE } },
        error: new Error('Survey service unavailable'),
      },
    ]);
    await pickLeafAndContinue();

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Survey service unavailable'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled());
    expect(screen.getByTestId('category-step')).toBeInTheDocument();
  });
});

describe('host request helpers', () => {
  it('sends blank category ids as null and each answer as value + values', () => {
    expect(
      hostRequestInput(
        { super_category_id: '', category_id: 'c1', sub_category_id: '' },
        [{ qid: 'text', value: 'Hi' }, { qid: 'multi', values: ['A', 'B'] }],
        'survey-9',
      ),
    ).toEqual({
      super_category_id: null,
      category_id: 'c1',
      sub_category_id: null,
      survey_id: 'survey-9',
      answers: [
        { qid: 'text', value: 'Hi', values: [] },
        { qid: 'multi', value: null, values: ['A', 'B'] },
      ],
    });
  });

  it('treats a lookup that returned nothing like a category without a survey', () => {
    const survey = makeSurvey([]);
    expect(surveyFrom(undefined)).toBeNull();
    expect(surveyFrom({ activeSurveyFor: null })).toBeNull();
    expect(surveyFrom({ activeSurveyFor: survey })).toBe(survey);
  });
});
