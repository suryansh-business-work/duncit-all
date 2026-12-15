import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CRM_CALL_WORKFLOW, PREVIEW_LEAD_SEARCH, SAVE_CRM_CALL_WORKFLOW } from '@/api/callWorkflow.gql';
import CallWorkflowBuilderPage from '@/pages/call-workflows/builder';
import { renderWithApollo } from '../helpers/renderWithApollo';

vi.mock('@xyflow/react', () => import('../helpers/fakeReactFlow'));

const nulls = { label: null, text: null, source: null, action: null, stage: null, note: null, callback_in_hours: null };

/** A saved workflow as the server returns it: every unused setting null. */
const saved = {
  id: 'wf1',
  name: 'Venue follow-up',
  description: 'Second call',
  entry_conditions: 'Venue owners who asked for a callback',
  is_active: true,
  graph: {
    nodes: [
      { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: nulls },
      { id: 'ask_1', type: 'ask', position: { x: 0, y: 140 }, data: { ...nulls, text: 'Free on Saturday?' } },
      { id: 'end_1', type: 'end', position: { x: 0, y: 280 }, data: nulls },
      { id: 'end_2', type: 'end', position: { x: 200, y: 280 }, data: nulls },
    ],
    edges: [
      { id: 'e_1', source: 'start', target: 'ask_1', data: { condition: null } },
      { id: 'e_2', source: 'ask_1', target: 'end_1', data: { condition: 'They say yes' } },
      { id: 'e_3', source: 'ask_1', target: 'end_2', data: { condition: 'They say no' } },
    ],
  },
};

const loadMock = (workflow: typeof saved | null): MockedResponse => ({
  request: { query: CRM_CALL_WORKFLOW, variables: { id: 'wf1' } },
  result: { data: { crmCallWorkflow: workflow } },
});

type SaveVars = { input: { id?: string; name: string; graph: { nodes: { id: string; data: object }[]; edges: { id: string; data: object }[] } } };

const saveMock = (outcome: Omit<MockedResponse, 'request'>, seen: SaveVars[] = []): MockedResponse => ({
  request: {
    query: SAVE_CRM_CALL_WORKFLOW,
    variables: (vars: Record<string, unknown>) => {
      seen.push(vars as SaveVars);
      return true;
    },
  },
  ...outcome,
});

const openEdit = (mocks: MockedResponse[]) =>
  renderWithApollo(<CallWorkflowBuilderPage />, [loadMock(saved), ...mocks], { route: '/call-workflows/wf1', path: '/call-workflows/:id' });

const openNew = (mocks: MockedResponse[] = []) => renderWithApollo(<CallWorkflowBuilderPage />, mocks, { route: '/call-workflows/new', path: '/call-workflows/new' });

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

describe('Dynamic Content builder page', () => {
  it('starts a new workflow with just its start step, and checks the drawing before sending anything', async () => {
    openNew();
    expect(screen.getByRole('heading', { name: 'New Dynamic Content' })).toBeInTheDocument();
    expect(screen.getByTestId('workflow-node-start')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Host pitch' } });
    fireEvent.change(screen.getByLabelText(/^Entry conditions/), { target: { value: 'New hosts' } });
    save();
    const alert = await screen.findByText('Fix the highlighted steps and arrows before saving.');
    expect(alert.closest('[role="alert"]')).toHaveTextContent('A workflow needs a start step and at least one more step');
  });

  it('creates a workflow drawn from the palette and opens it at its new address', async () => {
    const seen: SaveVars[] = [];
    openNew([saveMock({ result: { data: { saveCrmCallWorkflow: { id: 'wf9' } } } }, seen)]);
    fireEvent.click(screen.getByRole('button', { name: 'Add Say step' }));
    const panel = screen.getByTestId('workflow-node-panel');
    fireEvent.change(within(panel).getByLabelText(/What the AI says/), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByTestId('workflow-node-start'));
    fireEvent.mouseDown(within(screen.getByTestId('workflow-node-panel')).getByRole('combobox', { name: 'Connect to' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Say (say_1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add arrow' }));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: ' Host pitch ' } });
    fireEvent.change(screen.getByLabelText(/^Entry conditions/), { target: { value: 'New hosts' } });
    save();

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/call-workflows\/wf9$/));
    expect(seen[0].input).toMatchObject({
      name: 'Host pitch',
      graph: {
        nodes: [
          { id: 'start', data: {} },
          { id: 'say_1', data: { text: 'Hello' } },
        ],
        edges: [{ id: 'e_1', data: {} }],
      },
    });
    expect(seen[0].input.id).toBeUndefined();
  });

  it('loads a saved workflow and saves it again in place', async () => {
    const seen: SaveVars[] = [];
    openEdit([saveMock({ result: { data: { saveCrmCallWorkflow: { id: 'wf1' } } } }, seen)]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Edit Dynamic Content · Venue follow-up' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Venue follow-up');
    save();
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0].input).toMatchObject({ id: 'wf1', name: 'Venue follow-up' });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/call-workflows\/wf1$/);
    expect(screen.queryByText(/Fix the highlighted/)).toBeNull();
  });

  it('marks what the server refused on the arrow, the field and the drawing it names', async () => {
    const refusal = {
      message: 'Invalid workflow',
      extensions: {
        code: 'BAD_USER_INPUT',
        fields: [
          { field: 'graph.edges.1.data.condition', message: 'Server: say when' },
          { field: 'name', message: 'Name taken' },
          { field: 'graph', message: 'Whole drawing bad' },
        ],
      },
    };
    openEdit([saveMock({ result: { errors: [refusal] } })]);
    await screen.findByRole('heading', { name: /Venue follow-up/ });
    save();
    expect(await screen.findByText('Name taken')).toBeInTheDocument();
    expect(screen.getByText('Whole drawing bad')).toBeInTheDocument();
    expect(document.querySelector('[data-id="e_2"]')).toHaveAttribute('aria-label', 'They say yes · Server: say when');
  });

  it('says why a save failed for any other reason', async () => {
    openEdit([saveMock({ error: new Error('Network down') })]);
    await screen.findByRole('heading', { name: /Venue follow-up/ });
    save();
    expect(await screen.findByText(/Network down/)).toBeInTheDocument();
    expect(screen.queryByText(/Fix the highlighted/)).toBeNull();
  });

  it('says a workflow no longer exists, with a way back to the list', async () => {
    renderWithApollo(<CallWorkflowBuilderPage />, [loadMock(null)], { route: '/call-workflows/wf1', path: '/call-workflows/:id' });
    expect(await screen.findByText('This workflow no longer exists.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Dynamic Content' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/call-workflows$/);
  });

  it('shows the read error instead of not-found', async () => {
    renderWithApollo(<CallWorkflowBuilderPage />, [{ request: { query: CRM_CALL_WORKFLOW, variables: { id: 'wf1' } }, error: new Error('No access') }], {
      route: '/call-workflows/wf1',
      path: '/call-workflows/:id',
    });
    expect(await screen.findByText(/No access/)).toBeInTheDocument();
    expect(screen.queryByText('This workflow no longer exists.')).toBeNull();
  });

  it('opens and closes the preview of a saved workflow', async () => {
    openEdit([
      {
        request: { query: PREVIEW_LEAD_SEARCH, variables: { input: { search: undefined, page_size: 10, sort: 'NEWEST' } } },
        result: { data: { searchCrmLeads: { rows: [] } } },
      },
    ]);
    await screen.findByRole('heading', { name: /Venue follow-up/ });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview · Venue follow-up' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
