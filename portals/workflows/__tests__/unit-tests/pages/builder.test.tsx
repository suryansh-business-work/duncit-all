import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import { canvas } from '../../mocks/canvas';
import { catalog, improvement, input, insights, page, stats, tool, workflow, workflowRow, step } from '../../mocks/fixtures';
import { renderPage, type Answers } from '../../testkit';

vi.mock('../../../src/canvas/FlowCanvas', () => import('../../mocks/canvas'));
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  ModelSelect: ({ label, value, onChange }: { label: string; value: string; onChange: (model: string) => void }) => <input aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />,
}));

import BuilderPage from '../../../src/pages/builder/BuilderPage';

const base = (over: Answers = {}): Answers => ({
  Workflow: () => ({ workflow: workflow() }),
  WorkflowNodeKinds: () => ({ workflowNodeKinds: catalog }),
  WorkflowNodeStats: () => ({ workflowNodeStats: [stats()] }),
  WorkflowTool: () => ({ workflowTool: tool() }),
  WorkflowTools: () => ({ workflowTools: { __typename: 'WorkflowToolPage', tools: [tool(), tool({ name: 'crm_search_leads', summary: 'Finds leads', risk: 'READ' })], total: 2 } }),
  WorkflowToolCategories: () => ({ workflowToolCategories: [{ __typename: 'WorkflowToolCategory', key: 'marketing', label: 'Marketing', count: 2 }] }),
  WorkflowNodeExecutions: () => ({ workflowNodeExecutions: [step()] }),
  WorkflowsTable: () => ({ workflowsTable: page('WorkflowTablePage', [workflowRow(), workflowRow({ id: 'w2', name: 'Find leads' })]) }),
  SaveWorkflowGraph: () => ({ saveWorkflowGraph: workflow({ version: 4 }) }),
  ...over,
});

async function open(answers: Answers = {}, at = '/workflows/w1') {
  const view = renderPage(<BuilderPage />, { answers: base(answers), at, path: '/workflows/:workflowId' });
  await screen.findByTestId('workflow-builder');
  return view;
}

const select = (id: string) => fireEvent.click(screen.getByTestId(`node-${id}`));
const save = async (view: Awaited<ReturnType<typeof open>>) => {
  fireEvent.click(screen.getByTestId('workflow-save'));
  await waitFor(() => expect(view.count('SaveWorkflowGraph')).toBe(1));
  return (view.sent('SaveWorkflowGraph') as { graph: { nodes: { id: string; kind: string; title: string; notes: string; config_json: string }[]; edges: object[]; inputs: object[] }; expected_version: number }) ?? {};
};

beforeEach(() => {
  canvas.props = null;
});

describe('the builder', () => {
  it('opens a workflow with its steps, its arrows and how often each step ran', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Weekly social plan' })).toBeInTheDocument();
    expect(screen.getByText('Version 3')).toBeInTheDocument();
    expect(screen.getByText('Ready to run')).toBeInTheDocument();
    expect(screen.getByTestId('edges')).toHaveTextContent('start:next:plan plan:next:pick pick:go:save');
    await waitFor(() => expect(screen.getByTestId('node-plan')).toHaveAttribute('data-runs', '9'));
    expect(screen.getByText(/Press a step to see its settings/)).toBeInTheDocument();
  });

  it('adds a step from the palette, connects it and saves the drawing with the version it was read at', async () => {
    const view = await open();
    fireEvent.click(screen.getByRole('button', { name: /Add Tell the team/ }));
    expect(screen.getByText('Not saved')).toBeInTheDocument();
    act(() => canvas.props!.edit!.onConnect({ source: 'save', sourceHandle: 'next', target: 'notify', targetHandle: null }));
    act(() => canvas.props!.edit!.onConnect({ source: 'save', sourceHandle: null, target: 'save', targetHandle: null }));
    const sent = await save(view);
    expect(sent.expected_version).toBe(3);
    expect(sent.graph.nodes.map((node) => node.id)).toEqual(['start', 'plan', 'pick', 'save', 'notify']);
    expect(sent.graph.edges).toContainEqual({ source: 'save', source_handle: 'next', target: 'notify' });
    expect(sent.graph.inputs).toEqual([{ key: 'city', label: 'City', type: 'TEXT', required: false, default_value: 'Lucknow', help: '', options: [] }]);
    await screen.findByText('Version 4');
    expect(screen.queryByText('Not saved')).not.toBeInTheDocument();
  });

  it('keeps the start, and takes a removed step’s arrows with it', async () => {
    await open();
    act(() => canvas.props!.edit!.onNodesChange(new NodeChangeset([{ id: 'start', type: 'remove' }])));
    expect(screen.getByTestId('node-start')).toBeInTheDocument();
    select('pick');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete step' }));
    expect(screen.queryByTestId('node-pick')).not.toBeInTheDocument();
    expect(screen.getByTestId('edges')).toHaveTextContent(/^start:next:plan$/);
  });

  it('drops a step where it was let go, and moves and removes by the canvas', async () => {
    await open();
    act(() => canvas.props!.edit!.onDropKind('delay', { x: 10, y: 20 }));
    expect(canvas.props!.nodes.find((node) => node.id === 'delay')!.position).toEqual({ x: 10, y: 20 });
    act(() => canvas.props!.edit!.onDropKind('from-the-future', { x: 0, y: 0 }));
    act(() => canvas.props!.edit!.onNodesChange(new NodeChangeset([{ id: 'delay', type: 'position', position: { x: 50, y: 60 } }])));
    expect(canvas.props!.nodes.find((node) => node.id === 'delay')!.position).toEqual({ x: 50, y: 60 });
    act(() => canvas.props!.edit!.onEdgesChange(new EdgeChangeset([{ id: 'pick:go:save', type: 'remove' }])));
    expect(screen.getByTestId('edges')).toHaveTextContent('start:next:plan plan:next:pick');
  });

  it('finds a step in the palette by words', async () => {
    await open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search steps' }), { target: { value: 'zzz' } });
    expect(screen.getByText('No step matches.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search steps' }), { target: { value: 'wait' } });
    expect(screen.getByRole('button', { name: /Add Wait/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Tell the team/ })).not.toBeInTheDocument();
  });

  it('says what must be fixed before it runs', async () => {
    await open({ Workflow: () => ({ workflow: workflow({ issues: [{ __typename: 'WorkflowIssue', node_id: 'save', field: 'tool', level: 'ERROR', message: 'Choose a Duncit tool' } as never] }) }) });
    expect(screen.getByTestId('workflow-health')).toHaveTextContent('1 to fix');
    select('save');
    expect(await screen.findByText('Choose a Duncit tool')).toBeInTheDocument();
  });

  it('switches on and off, tidies, and asks AI for a change', async () => {
    const view = await open({
      SetWorkflowStatus: ({ status }) => ({ setWorkflowStatus: workflow({ status: status as 'ACTIVE' }) }),
      TidyWorkflow: () => ({ tidyWorkflow: workflow({ version: 5 }) }),
      ReviseWorkflow: () => ({ reviseWorkflow: workflow({ version: 6 }) }),
    });
    fireEvent.click(screen.getByTestId('workflow-status-toggle'));
    await screen.findByText('Active');
    expect(view.sent('SetWorkflowStatus')).toEqual({ id: 'w1', status: 'ACTIVE' });
    await waitFor(() => expect(screen.getByTestId('workflow-status-toggle')).toBeEnabled());
    fireEvent.click(screen.getByTestId('workflow-status-toggle'));
    await screen.findByText('Paused');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tidy' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Tidy' }));
    await screen.findByText('Version 5');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change with AI' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Change with AI' }));
    fireEvent.change(screen.getByRole('textbox', { name: /What should it do/ }), { target: { value: 'Ask me before saving' } });
    fireEvent.click(screen.getByRole('button', { name: 'Draw it' }));
    await screen.findByText('Version 6');
    expect(view.sent('ReviseWorkflow')).toEqual({ id: 'w1', request: 'Ask me before saving' });
  });

  it('stays as it is when the server refuses, and says why', async () => {
    await open({
      SaveWorkflowGraph: () => {
        throw new Error('Somebody else changed this workflow');
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Wait/ }));
    fireEvent.click(screen.getByTestId('workflow-save'));
    expect(await screen.findByText('Somebody else changed this workflow')).toBeInTheDocument();
    expect(screen.getByText('Not saved')).toBeInTheDocument();
  });

  it('asks before leaving unsaved work, and leaves at once without any', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Add Wait/ }));
    expect(globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'All workflows' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Leave without saving?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/workflows$/));
    expect(screen.queryByTestId('workflow-builder')).not.toBeInTheDocument();
  });

  it('starts a run and opens it', async () => {
    const view = await open({ RunWorkflow: () => ({ runWorkflow: { __typename: 'WorkflowRun', id: 'r7' } }) });
    fireEvent.click(screen.getByTestId('workflow-run'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('textbox', { name: 'City' })).toHaveValue('Lucknow');
    fireEvent.click(within(dialog).getByRole('switch'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs/r7'));
    expect(view.sent('RunWorkflow')).toEqual({ input: { workflow_id: 'w1', inputs_json: '{"city":"Lucknow"}', mode: 'TEST' } });
  });

  it('schedules from here, goes full screen, and refuses a path without a workflow', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'full' }));
    expect(screen.getByTestId('workflow-canvas')).toHaveAttribute('data-full', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/scheduler?workflow=w1'));
  });

  it('says so when the workflow cannot be read', async () => {
    renderPage(<BuilderPage />, {
      answers: base({
        Workflow: () => {
          throw new Error('This workflow is not there any more');
        },
      }),
      at: '/workflows/w9',
      path: '/workflows/:workflowId',
    });
    expect(await screen.findByText('This workflow is not there any more')).toBeInTheDocument();
  });

  it('a path that names none goes back to the list', async () => {
    renderPage(<BuilderPage />, { answers: base(), at: '/other', path: '/other' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows'));
  });
});

describe('a selected step', () => {
  it('is named, noted and set, and every edit goes into the drawing', async () => {
    const view = await open();
    select('plan');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Name on the canvas' }), { target: { value: 'Draft the plan' } });
    fireEvent.change(screen.getByRole('textbox', { name: /What to write/ }), { target: { value: 'Plan 14 posts' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Ask Ravi' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'AI model' }), { target: { value: 'gpt-test' } });
    expect(screen.queryByRole('textbox', { name: 'Shape of the answer' })).not.toBeInTheDocument();
    const sent = await save(view);
    const plan = sent.graph.nodes.find((node) => node.id === 'plan')!;
    expect(plan).toMatchObject({ title: 'Draft the plan', notes: 'Ask Ravi' });
    expect(JSON.parse(plan.config_json)).toMatchObject({ prompt: 'Plan 14 posts', format: 'TEXT', model: 'gpt-test' });
  });

  it('shows only the settings that mean something together', async () => {
    await open();
    act(() => canvas.props!.edit!.onDropKind('delay', { x: 0, y: 0 }));
    expect(await screen.findByRole('spinbutton', { name: 'How long' })).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Mode' }));
    fireEvent.click(await screen.findByRole('option', { name: 'until' }));
    await waitFor(() => expect(screen.queryByRole('spinbutton', { name: 'How long' })).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Until' })).toBeInTheDocument();
  });

  it('says what a setting must be', async () => {
    await open();
    act(() => canvas.props!.edit!.onDropKind('tool', { x: 0, y: 0 }));
    expect(await screen.findByText('This is required.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tries again' }), { target: { value: '9' } });
    expect(await screen.findByText('Must be 5 or less.')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Seconds between tries' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tries again' }), { target: { value: '' } });
    await waitFor(() => expect(screen.queryByText('Must be 5 or less.')).not.toBeInTheDocument());
    expect(screen.queryByRole('spinbutton', { name: 'Seconds between tries' })).not.toBeInTheDocument();
  });

  it('is given any Duncit tool, with what it takes beside it', async () => {
    const view = await open();
    act(() => canvas.props!.edit!.onDropKind('tool', { x: 0, y: 0 }));
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Area' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Marketing (2)' }));
    const box = screen.getByRole('combobox', { name: /Duncit tool/ });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'leads' } });
    await waitFor(() => expect(view.sent('WorkflowTools')).toEqual({ search: 'leads', category: 'marketing', page_size: 40 }));
    fireEvent.click(await screen.findByRole('option', { name: /crm_search_leads/ }));
    expect(await screen.findByText('title *: string')).toBeInTheDocument();
    const args = screen.getByRole('textbox', { name: 'What it is given' });
    fireEvent.change(args, { target: { value: '{"title"' } });
    expect(screen.getByText('This is not a JSON object.')).toBeInTheDocument();
    fireEvent.change(args, { target: { value: '{"title":"{{steps.plan}}"}' } });
    expect(screen.queryByText('This is not a JSON object.')).not.toBeInTheDocument();
    const sent = await save(view);
    expect(JSON.parse(sent.graph.nodes.find((node) => node.id === 'tool')!.config_json)).toMatchObject({ tool: 'crm_search_leads', args: { title: '{{steps.plan}}' } });
  });

  it('is trusted only by a person, for a step that changes data, and only when saved', async () => {
    const trusted = workflow({ trusted_steps: [{ __typename: 'WorkflowTrustedStep', node_id: 'save', tool: 'x', by_name: 'Asha Rao', at: '2026-12-01T09:00:00.000Z' } as never] });
    const view = await open({ TrustWorkflowStep: ({ trusted: on }) => ({ trustWorkflowStep: on ? trusted : workflow() }) });
    select('save');
    const toggle = await screen.findByRole('switch', { name: /without asking each time/ });
    fireEvent.click(toggle);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trust it' }));
    expect(await screen.findByText('Trusted by Asha Rao')).toBeInTheDocument();
    expect(view.sent('TrustWorkflowStep')).toEqual({ workflow_id: 'w1', node_id: 'save', trusted: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('switch', { name: /without asking each time/ }));
    await screen.findByText(/Any change to either asks again/);
    fireEvent.click(screen.getByRole('button', { name: /Add Wait/ }));
    select('save');
    expect(await screen.findByText('Save the workflow first.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /without asking each time/ })).toBeDisabled();
  });

  it('offers no trust for a tool that only reads, or one that always asks', async () => {
    await open({ WorkflowTool: () => ({ workflowTool: tool({ always_asks: true, risky: true }) }) });
    select('save');
    expect(await screen.findByText('Always waits for a person')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /without asking each time/ })).not.toBeInTheDocument();
  });

  it('a request that sends data can be trusted; one that only reads needs none', async () => {
    await open({ WorkflowTool: () => ({ workflowTool: tool({ risky: true }) }) });
    act(() => canvas.props!.edit!.onDropKind('http_request', { x: 0, y: 0 }));
    await screen.findByRole('combobox', { name: 'Method' });
    expect(screen.queryByRole('switch', { name: /without asking/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Method' }));
    fireEvent.click(await screen.findByRole('option', { name: 'post' }));
    expect(await screen.findByRole('switch', { name: /without asking/ })).toBeInTheDocument();
    select('save');
    expect(await screen.findByText('Risky: waits for a person')).toBeInTheDocument();
  });

  it('is connected and disconnected without a pointer', async () => {
    await open();
    select('pick');
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'again' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Save drafts' }));
    expect(screen.getByTestId('edges')).toHaveTextContent('pick:again:save');
    fireEvent.click(screen.getAllByTestId('CancelIcon')[0]);
    expect(screen.getByTestId('edges')).not.toHaveTextContent('pick:go:save');
  });

  it('loses the arrows of an exit its settings no longer give it', async () => {
    await open();
    select('pick');
    fireEvent.change((await screen.findAllByRole('textbox', { name: 'Key' }))[0], { target: { value: 'fine now' } });
    await waitFor(() => expect(screen.getByTestId('node-pick')).toHaveAttribute('data-exits', 'fine_now,again'));
    expect(screen.getByTestId('edges')).not.toHaveTextContent('pick:go:save');
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Label' })[0], { target: { value: 'Fine' } });
    fireEvent.change(screen.getAllByRole('textbox', { name: 'When' })[0], { target: { value: 'It is fine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add option' }));
    await waitFor(() => expect(screen.getByTestId('node-pick')).toHaveAttribute('data-exits', 'fine_now,again,option'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove option 2' }));
    await waitFor(() => expect(screen.getByTestId('node-pick')).toHaveAttribute('data-exits', 'fine_now,option'));
  });

  it('compares values by rules', async () => {
    const view = await open();
    act(() => canvas.props!.edit!.onDropKind('condition', { x: 0, y: 0 }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add rule' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Value' }), { target: { value: '{{steps.plan}}' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'With' }), { target: { value: 'yoga' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Compare' }));
    fireEvent.click(await screen.findByRole('option', { name: 'is empty' }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'With' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 2' }));
    const sent = await save(view);
    expect(JSON.parse(sent.graph.nodes.find((node) => node.id === 'condition')!.config_json).rules).toEqual([{ left: '{{steps.plan}}', operator: 'is_empty', right: 'yoga' }]);
  });

  it('runs another workflow, never itself, and tells people one a line', async () => {
    const view = await open();
    act(() => canvas.props!.edit!.onDropKind('subflow', { x: 0, y: 0 }));
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /Workflow/ }));
    expect(await screen.findByRole('option', { name: 'Find leads' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Weekly social plan' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Find leads' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Wait for' }));
    act(() => canvas.props!.edit!.onDropKind('notify', { x: 0, y: 0 }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Who (email addresses)' }), { target: { value: 'a@duncit.com\n\nb@duncit.com' } });
    const sent = await save(view);
    expect(JSON.parse(sent.graph.nodes.find((node) => node.id === 'subflow')!.config_json)).toEqual({ workflow_id: 'w2', wait: false });
    expect(JSON.parse(sent.graph.nodes.find((node) => node.id === 'notify')!.config_json).to).toEqual(['a@duncit.com', 'b@duncit.com']);
  });

  it('is copied beside itself', async () => {
    await open();
    select('plan');
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate step' }));
    expect(screen.getByTestId('node-plan_2')).toBeInTheDocument();
    expect(screen.getByTestId('node-plan_2')).toHaveAttribute('data-runs', '0');
    select('start');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete step' })).not.toBeInTheDocument());
  });

  it('shows how often it ran and what each execution was given and answered', async () => {
    const view = await open();
    await waitFor(() => expect(screen.getByTestId('node-plan')).toHaveAttribute('data-runs', '9'));
    select('plan');
    fireEvent.click(await screen.findByRole('tab', { name: 'Figures' }));
    const figures = await screen.findByTestId('workflow-step-figures');
    expect(figures).toHaveTextContent('Ran9');
    expect(figures).toHaveTextContent('The model did not answer');
    expect(view.sent('WorkflowNodeExecutions')).toEqual({ workflow_id: 'w1', node_id: 'plan', limit: 20 });
    fireEvent.click(await within(figures).findByRole('button', { name: /Write the plan/ }));
    expect(await screen.findByText(/Monday: yoga/)).toBeInTheDocument();
    expect(screen.getByText(/"Plan 7 posts"/)).toBeInTheDocument();
    expect(within(figures).getByRole('link', { name: 'All runs' })).toHaveAttribute('href', '/runs?workflow=w1');
    select('save');
    expect(await screen.findByText('This step has not run yet.')).toBeInTheDocument();
  });
});

describe('the workflow itself', () => {
  it('its details are saved without touching the drawing being edited', async () => {
    const view = await open({ UpdateWorkflow: ({ input: details }) => ({ updateWorkflow: workflow({ ...(details as object), nodes: [] }) }) }, '/workflows/w1?selectedtab=workflow');
    fireEvent.click(screen.getByRole('button', { name: /Add Wait/ }));
    const form = await screen.findByTestId('workflow-details-form');
    expect(form).toHaveTextContent('Its runs have the permissions of Asha Rao.');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Name' }), { target: { value: 'Social plan' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await screen.findByRole('heading', { level: 1, name: 'Social plan' });
    expect(view.sent('UpdateWorkflow')).toEqual({ id: 'w1', input: { name: 'Social plan', description: 'Seven posts a week', tags: ['social'], approval_mode: 'RISKY', concurrency: 'SKIP', max_minutes: 30, notify_on_failure: true } });
    expect(screen.getByTestId('node-delay')).toBeInTheDocument();
  });

  it('its inputs are added, described and removed, and go with the drawing', async () => {
    const view = await open({ Workflow: () => ({ workflow: workflow({ inputs: [] }) }) }, '/workflows/w1?selectedtab=inputs');
    expect(screen.getByText('This workflow asks for nothing.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add input' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Key' }), { target: { value: 'post count' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Label' }), { target: { value: 'How many posts' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Value when none is given' }), { target: { value: '7' } });
    expect(screen.getByRole('switch', { name: 'Required' })).toHaveAccessibleDescription('A run cannot start while this has no value.');
    fireEvent.click(screen.getByRole('switch', { name: 'Required' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Choice' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Options, one a line' }), { target: { value: '7\n14' } });
    expect(screen.getByText(/\{\{inputs\.post_count\}\}/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add input' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove value' }));
    const sent = await save(view);
    expect(sent.graph.inputs).toEqual([{ key: 'post_count', label: 'How many posts', type: 'SELECT', required: true, default_value: '7', help: '', options: ['7', '14'] }]);
  });

  it('every version can be brought back', async () => {
    const version = (n: number, note = '') => ({ __typename: 'WorkflowVersion', id: `v${n}`, version: n, note, node_count: 4, created_by_name: 'Asha Rao', created_at: '2026-11-30T04:30:00.000Z' });
    const view = await open({ WorkflowVersions: () => ({ workflowVersions: [version(3), version(2, 'Added a check')] }), RestoreWorkflowVersion: () => ({ restoreWorkflowVersion: workflow({ version: 4 }) }) }, '/workflows/w1?selectedtab=versions');
    const list = await screen.findByTestId('workflow-versions');
    expect(list).toHaveTextContent('Version 2: Added a check');
    expect(within(list).getByText('Current')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: 'Bring back version 2?' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bring back' }));
    await screen.findByText('Version 2 is back, as a new version.');
    expect(view.sent('RestoreWorkflowVersion')).toEqual({ workflow_id: 'w1', version: 2 });
    await waitFor(() => expect(view.count('WorkflowVersions')).toBe(2));
  });

  it('its insights say how good it is, why, and how it could be better', async () => {
    const view = await open(
      {
        WorkflowInsights: () => ({ workflowInsights: insights(), workflowImprovements: [improvement(), improvement({ id: 'im2', status: 'APPLIED', impact: 'LOW' })] }),
        ImproveWorkflow: () => ({ improveWorkflow: [{ __typename: 'WorkflowImprovement', id: 'im3' }] }),
        SetWorkflowImprovementStatus: ({ id, status }) => ({ setWorkflowImprovementStatus: { __typename: 'WorkflowImprovement', id, status } }),
      },
      '/workflows/w1?selectedtab=insights'
    );
    const panel = await screen.findByTestId('workflow-insights');
    expect(panel).toHaveTextContent('82');
    expect(panel).toHaveTextContent('RatingsNot measured');
    expect(panel).toHaveTextContent('The post was refused');
    expect(panel).toHaveTextContent('Ravi: Good');
    expect(panel).toHaveTextContent('5 approved, 1 rejected');
    expect(screen.getAllByTestId('workflow-improvement')[1]).toHaveTextContent('Done');
    fireEvent.click(within(panel).getByRole('button', { name: 'Ask AI' }));
    await waitFor(() => expect(view.count('WorkflowInsights')).toBe(2));
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Mark as done' })).toBeEnabled());
    fireEvent.click(within(panel).getByRole('button', { name: 'Mark as done' }));
    await waitFor(() => expect(view.sent('SetWorkflowImprovementStatus')).toEqual({ id: 'im1', status: 'APPLIED' }));
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Dismiss' })).toBeEnabled());
    fireEvent.click(within(panel).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(view.sent('SetWorkflowImprovementStatus')).toEqual({ id: 'im1', status: 'DISMISSED' }));
  });

  it('one that never ran has no score, and no made-up figures', async () => {
    const none = { success_rate: null, useful_rate: null, rating: null, decision_accuracy: null, __typename: 'WorkflowScoreParts' };
    await open({ WorkflowInsights: () => ({ workflowInsights: insights({ score: null, parts: none, ratings: [], failure_causes: [] }), workflowImprovements: [] }) }, '/workflows/w1?selectedtab=insights');
    const panel = await screen.findByTestId('workflow-insights');
    expect(panel).toHaveTextContent('It has not run yet.');
    expect(panel).toHaveTextContent('Nobody rated it yet.');
    expect(panel).toHaveTextContent('No suggestions yet.');
  });
});

describe('an input list', () => {
  it('keeps its keys apart', async () => {
    await open({ Workflow: () => ({ workflow: workflow({ inputs: [input({ key: 'value' })] }) }) }, '/workflows/w1?selectedtab=inputs');
    fireEvent.click(await screen.findByRole('button', { name: 'Add input' }));
    expect(screen.getAllByRole('textbox', { name: 'Key' }).map((box) => (box as HTMLInputElement).value)).toEqual(['value', 'value_2']);
  });
});
