import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CRM_CALL_WORKFLOW_PREVIEW, PREVIEW_LEAD_SEARCH } from '@/api/callWorkflow.gql';
import PreviewDialog, { prettyJson } from '@/pages/call-workflows/builder/PreviewDialog';
import { renderWithApollo } from '../helpers/renderWithApollo';

const leads = [
  { id: 'v1', entity_type: 'VENUE_LEAD', name: 'Blue Cafe', city: 'Lucknow' },
  { id: 'h1', entity_type: 'HOST_LEAD', name: 'Asha', city: null },
];

const searchMock = (search: string | undefined, rows = leads): MockedResponse => ({
  request: { query: PREVIEW_LEAD_SEARCH, variables: { input: { search, page_size: 10, sort: 'NEWEST' } } },
  result: { data: { searchCrmLeads: { rows } } },
});

const previewMock = (outcome: Omit<MockedResponse, 'request'>): MockedResponse => ({
  request: { query: CRM_CALL_WORKFLOW_PREVIEW, variables: { id: 'wf1', entity_type: 'VENUE_LEAD', lead_id: 'v1' } },
  ...outcome,
});

const open = (mocks: MockedResponse[]) => {
  const onClose = vi.fn();
  renderWithApollo(<PreviewDialog open workflowId="wf1" workflowName="Venue follow-up" onClose={onClose} />, mocks);
  return { onClose };
};

const pickBlueCafe = async () => {
  const input = screen.getByRole('combobox', { name: 'Lead' });
  fireEvent.mouseDown(input);
  fireEvent.click(await screen.findByRole('option', { name: 'Blue Cafe · Lucknow' }));
};

describe('prettyJson', () => {
  it('indents JSON and leaves other text as it came', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('not json')).toBe('not json');
  });
});

describe('Dynamic Content preview', () => {
  it('shows the live data and instructions for the picked lead, placing no call', async () => {
    open([
      searchMock(undefined),
      previewMock({
        result: {
          data: {
            crmCallWorkflowPreview: {
              instructions: 'Follow the steps.',
              data: [
                { source: 'lead_profile', value: '{"name":"Blue Cafe"}' },
                { source: 'notes', value: 'No notes' },
              ],
            },
          },
        },
      }),
    ]);
    expect(screen.getByText('No call is placed and nothing changes.')).toBeInTheDocument();
    const run = screen.getByRole('button', { name: 'Show preview' });
    expect(run).toBeDisabled();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Lead' }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByText('Venue leads')).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: 'Asha' })).toBeInTheDocument();
    fireEvent.click(within(listbox).getByRole('option', { name: 'Blue Cafe · Lucknow' }));
    fireEvent.click(run);

    const result = await screen.findByTestId('workflow-preview-result');
    expect(within(result).getByText('Lead profile')).toBeInTheDocument();
    expect(result.querySelectorAll('pre')[0].textContent).toBe('{\n  "name": "Blue Cafe"\n}');
    expect(within(result).getByText('No notes')).toBeInTheDocument();
    expect(within(result).getByText('Follow the steps.')).toBeInTheDocument();
  });

  it('says why a preview was refused', async () => {
    open([searchMock(undefined), previewMock({ error: new Error('Lead not found') })]);
    await pickBlueCafe();
    fireEvent.click(screen.getByRole('button', { name: 'Show preview' }));
    expect(await screen.findByText(/Lead not found/)).toBeInTheDocument();
    expect(screen.queryByTestId('workflow-preview-result')).toBeNull();
  });

  it('searches as a name is typed and says when nothing matches', async () => {
    open([searchMock(undefined), searchMock('zz', [])]);
    const input = screen.getByRole('combobox', { name: 'Lead' });
    // The field keeps what is typed only while it has focus, as it does for a person typing.
    input.focus();
    fireEvent.mouseDown(input);
    expect(await screen.findByRole('option', { name: 'Asha' })).toBeInTheDocument();
    fireEvent.change(input, { target: { value: ' zz ' } });
    expect(await screen.findByText('No leads found', {}, { timeout: 2000 })).toBeInTheDocument();
  });

  it('says why the lead search failed instead of showing an empty list', async () => {
    open([{ request: { query: PREVIEW_LEAD_SEARCH, variables: { input: { search: undefined, page_size: 10, sort: 'NEWEST' } } }, error: new Error('Search is down') }]);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Lead' }));
    expect(await screen.findByText(/Search is down/)).toBeInTheDocument();
  });

  it('closes', async () => {
    const { onClose } = open([searchMock(undefined)]);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
