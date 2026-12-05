import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import LeadStagesSettingsPage from '@/pages/lead-stages-settings';
import { LEAD_STAGES, SUGGEST_LEAD_STAGES, type LeadStageDraft } from '@/api/leadStages.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { savedStages } from './fixtures';

const draft = (over: Partial<LeadStageDraft> & Pick<LeadStageDraft, 'name'>): LeadStageDraft => ({
  __typename: 'CrmLeadStageDraft',
  id: null,
  description: '',
  exit_criteria: '',
  tone: 'INFO',
  phase: 'SALES',
  outcome: 'OPEN',
  probability: 50,
  target_days: null,
  ...over,
});

const suggestion = {
  __typename: 'CrmLeadStageSuggestion',
  reason: 'A site visit is where venue deals are won or lost.',
  stages: [
    draft({ id: 's-new', name: 'New', phase: 'MARKETING', probability: 10, target_days: 3 }),
    draft({ name: 'Site visit', description: 'The owner shows the space.', probability: 55 }),
    draft({ id: 's-won', name: 'Won', tone: 'SUCCESS', outcome: 'WON', probability: 0 }),
  ],
};

const suggestMock = (goal: string | null, result: MockedResponse['result']): MockedResponse => ({
  request: { query: SUGGEST_LEAD_STAGES, variables: { entity_type: 'VENUE_LEAD', goal } },
  result,
});
const stages: MockedResponse = { request: { query: LEAD_STAGES, variables: { entity_type: 'VENUE_LEAD' } }, result: { data: { crmLeadStages: savedStages() } } };

let notices: string[] = [];
const onNotify = (event: Event) => notices.push((event as CustomEvent<{ message: string }>).detail.message);
beforeEach(() => {
  notices = [];
  window.addEventListener('duncit:notify', onNotify);
});
afterEach(() => window.removeEventListener('duncit:notify', onNotify));

const openDialog = async (mocks: MockedResponse[]) => {
  renderWithApollo(<LeadStagesSettingsPage />, [stages, ...mocks], { route: '/settings/lead-stages' });
  fireEvent.click(await screen.findByTestId('stages-ai-open'));
  return screen.findByTestId('stages-ai-dialog');
};

describe('Suggest stages with AI', () => {
  it('suggests for the trimmed goal, marks kept and new stages, and puts them in the editor unsaved', async () => {
    const dialog = await openDialog([suggestMock('Add a site visit', { data: { suggestCrmLeadStages: suggestion } })]);
    expect(within(dialog).getByTestId('stages-ai-apply')).toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('stages-ai-goal'), { target: { value: '  Add a site visit ' } });
    fireEvent.click(within(dialog).getByTestId('stages-ai-suggest'));

    const list = await within(dialog).findByTestId('stages-ai-suggestion');
    expect(within(list).getByTestId('stages-ai-stage-0')).toHaveTextContent('Keeps a current stage');
    expect(within(list).getByTestId('stages-ai-stage-1')).toHaveTextContent('Site visitOpenNew stage');
    expect(within(list).getByTestId('stages-ai-stage-1')).toHaveTextContent('The owner shows the space.');
    expect(list).toHaveTextContent('A site visit is where venue deals are won or lost.');

    fireEvent.click(within(dialog).getByTestId('stages-ai-apply'));
    await waitFor(() => expect(screen.queryByTestId('stages-ai-dialog')).toBeNull());
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['New', 'Site visit', 'Won']);
    expect(notices).toEqual(['The suggestion is in the editor. Review it, then save.']);
    expect(screen.getByTestId('stages-unsaved')).toBeInTheDocument();
    expect(screen.getByTestId('stages-save')).toBeEnabled();
  });

  it('asks with no goal when the box is left empty', async () => {
    const dialog = await openDialog([suggestMock(null, { data: { suggestCrmLeadStages: suggestion } })]);
    fireEvent.click(within(dialog).getByTestId('stages-ai-suggest'));
    expect(await within(dialog).findByTestId('stages-ai-suggestion')).toBeInTheDocument();
  });

  it('shows the server’s reason when the AI cannot suggest, and keeps the editor as it was', async () => {
    const dialog = await openDialog([suggestMock(null, { errors: [new GraphQLError('AI is switched off for the CRM.')] })]);
    fireEvent.click(within(dialog).getByTestId('stages-ai-suggest'));

    const alert = await within(dialog).findByTestId('stages-ai-error');
    expect(alert).toHaveTextContent('AI could not suggest stages.');
    expect(alert).toHaveTextContent('AI is switched off for the CRM.');
    expect(within(dialog).getByTestId('stages-ai-apply')).toBeDisabled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('stages-ai-dialog')).toBeNull());
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
  });

  it('treats an empty answer as a failed suggestion', async () => {
    const dialog = await openDialog([suggestMock(null, { data: null })]);
    fireEvent.click(within(dialog).getByTestId('stages-ai-suggest'));
    expect(await within(dialog).findByTestId('stages-ai-error')).toHaveTextContent('The server sent no answer. Try again.');
    expect(within(dialog).getByTestId('stages-ai-apply')).toBeDisabled();
  });

  it('refuses a goal longer than the server reads, without asking', async () => {
    const dialog = await openDialog([]);
    fireEvent.change(within(dialog).getByTestId('stages-ai-goal'), { target: { value: 'x'.repeat(601) } });
    fireEvent.click(within(dialog).getByTestId('stages-ai-suggest'));
    expect(await within(dialog).findByText('Use 600 characters or fewer.')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('stages-ai-suggestion')).toBeNull();
  });
});
