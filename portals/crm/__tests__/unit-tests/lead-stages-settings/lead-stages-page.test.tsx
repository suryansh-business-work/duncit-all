import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import LeadStagesSettingsPage from '@/pages/lead-stages-settings';
import { LEAD_STAGES, SAVE_LEAD_STAGES, type LeadStage } from '@/api/leadStages.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { savedInput, savedStages } from './fixtures';

const stagesMock = (entity_type: string, result: MockedResponse['result']): MockedResponse => ({
  request: { query: LEAD_STAGES, variables: { entity_type } },
  result,
});
const loaded = (entity_type: string, stages: LeadStage[] = savedStages()) => stagesMock(entity_type, { data: { crmLeadStages: stages } });

const editedInput = () => {
  const [created, ...rest] = savedInput();
  return { entity_type: 'VENUE_LEAD', stages: [{ ...created, description: 'Just arrived.' }, ...rest], reassign: [] };
};
const saveMock = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: SAVE_LEAD_STAGES, variables: { input: editedInput() } },
  result,
});

let notices: string[] = [];
const onNotify = (event: Event) => notices.push((event as CustomEvent<{ message: string }>).detail.message);
beforeEach(() => {
  notices = [];
  window.addEventListener('duncit:notify', onNotify);
});
afterEach(() => window.removeEventListener('duncit:notify', onNotify));

const renderPage = (mocks: MockedResponse[], route = '/settings/lead-stages') => renderWithApollo(<LeadStagesSettingsPage />, mocks, { route });

const editAndSave = async () => {
  fireEvent.change(await screen.findByTestId('stage-0-description'), { target: { value: 'Just arrived.' } });
  await waitFor(() => expect(screen.getByTestId('stages-save')).toBeEnabled());
  fireEvent.click(screen.getByTestId('stages-save'));
};

describe('Lead Stages settings page', () => {
  it('loads the venue-lead stages first, then each lead type from its tab', async () => {
    const host = savedStages().map((s) => (s.id === 's-new' ? { ...s, name: 'Host enquiry' } : s));
    renderPage([loaded('VENUE_LEAD'), loaded('HOST_LEAD', host)]);

    expect(screen.getByRole('heading', { name: 'Lead Stages', level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId('stages-loading')).toHaveAttribute('aria-label', 'Loading the stages');
    expect(await screen.findByTestId('stage-0-name')).toHaveValue('New');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Venue lead', 'Host lead', 'Ecomm lead', 'Creator lead', 'Community lead']);

    fireEvent.click(screen.getByRole('tab', { name: 'Host lead' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/lead-stages?selectedtab=HOST_LEAD');
    await waitFor(() => expect(screen.getByTestId('stage-0-name')).toHaveValue('Host enquiry'));
  });

  it('saves the edited pipeline, says so, and starts again from the answered stages', async () => {
    const answered = savedStages().map((s) => (s.id === 's-new' ? { ...s, description: 'Just arrived.' } : s));
    renderPage([loaded('VENUE_LEAD'), saveMock({ data: { saveCrmLeadStages: answered } })]);

    await editAndSave();
    await waitFor(() => expect(notices).toEqual(['Stages saved.']));
    await waitFor(() => expect(screen.queryByTestId('stages-unsaved')).toBeNull());
    expect(screen.getByTestId('stage-0-description')).toHaveValue('Just arrived.');
    expect(screen.getByTestId('stages-save')).toBeDisabled();
  });

  it('shows a refused save in the CRM’s words: on the stage it names, and above the list', async () => {
    const issues = [
      { code: 'NAME_DUPLICATE', index: 1, message: 'Two stages are called Contacted.' },
      { code: 'TOO_MANY', index: null, message: 'At most 20 stages.' },
      { code: 'SOMETHING_NEW', message: 'This build has no words for this one.' },
    ];
    const refusal = new GraphQLError('Invalid stages', { extensions: { code: 'BAD_USER_INPUT', reason: 'INVALID_STAGES', issues } });
    renderPage([loaded('VENUE_LEAD'), saveMock({ errors: [refusal] })]);

    await editAndSave();
    const alert = await screen.findByTestId('stages-save-failure');
    expect(alert).toHaveTextContent('The stages could not be saved.');
    expect(alert).toHaveTextContent('A pipeline can have at most 20 stages.');
    expect(alert).toHaveTextContent('This build has no words for this one.');
    expect(await within(screen.getByTestId('stage-card-1')).findByText('Another stage already has this name.')).toBeInTheDocument();
    expect(notices).toEqual([]);
    expect(screen.getByTestId('stages-unsaved')).toBeInTheDocument();
  });

  it('names a refusal that has a reason but no issues', async () => {
    const refusal = new GraphQLError('Stage has leads', { extensions: { code: 'BAD_USER_INPUT', reason: 'STAGE_HAS_LEADS' } });
    renderPage([loaded('VENUE_LEAD'), saveMock({ errors: [refusal] })]);

    await editAndSave();
    expect(await screen.findByTestId('stages-save-failure')).toHaveTextContent('Some removed stages still have leads. Pick where they go.');
  });

  it('does not call an answer without the saved stages a save', async () => {
    renderPage([loaded('VENUE_LEAD'), saveMock({ data: null })]);

    await editAndSave();
    expect(await screen.findByTestId('stages-save-failure')).toHaveTextContent('The server sent no answer. Try again.');
    expect(notices).toEqual([]);
    expect(screen.getByTestId('stages-unsaved')).toBeInTheDocument();
  });

  it('says when the stages could not be loaded, and loads them on retry', async () => {
    renderPage([stagesMock('VENUE_LEAD', { errors: [new GraphQLError('You cannot see the CRM settings.')] }), loaded('VENUE_LEAD')]);

    const alert = await screen.findByTestId('stages-load-error');
    expect(alert).toHaveTextContent('The stages could not be loaded.');
    expect(alert).toHaveTextContent('You cannot see the CRM settings.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('stage-0-name')).toHaveValue('New');
    expect(screen.queryByTestId('stages-load-error')).toBeNull();
  });
});
