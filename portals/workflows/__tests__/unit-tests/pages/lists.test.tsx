import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { approval, decision, input, lesson, page, runRow, schedule, workflow, workflowRow } from '../../mocks/fixtures';
import { columnValue, resetTableProbe } from '../../mocks/table-stub';
import { renderPage, type Answers } from '../../testkit';

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../../mocks/table-stub')).StubTable }));

import ApprovalsPage from '../../../src/pages/approvals/ApprovalsPage';
import DecisionsPage from '../../../src/pages/decisions/DecisionsPage';
import RunsPage from '../../../src/pages/runs/RunsPage';
import SchedulerPage from '../../../src/pages/scheduler/SchedulerPage';
import WorkflowsPage from '../../../src/pages/workflows/WorkflowsPage';

beforeEach(() => resetTableProbe());

const row = async (id: string) => screen.findByTestId(`row-${id}`);
const menu = async (id: string, item: string | RegExp) => {
  fireEvent.click(within(await row(id)).getByTestId('row-actions-menu'));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};
const dialog = () => screen.findByRole('dialog');
const pick = async (combobox: string | RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: combobox }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('the workflows', () => {
  const open = (answers: Answers = {}, rows = [workflowRow(), workflowRow({ id: 'w2', name: 'Find leads', status: 'PAUSED', success_rate: null, average_ms: null, rating: null, effectiveness: null, last_run_at: null, last_status: '', next_run_at: '2026-12-02T03:30:00.000Z', source: 'FUTURE' })]) =>
    renderPage(<WorkflowsPage />, { answers: { WorkflowsTable: () => ({ workflowsTable: page('WorkflowTablePage', rows) }), ...answers }, at: '/workflows' });

  it('are listed with how often they ran, how well and how good they are', async () => {
    open();
    const first = await row('w1');
    for (const text of ['Weekly social plan', 'Active', '12', '75%', '82', '1 min 5 s', '4.5 (2)']) expect(first).toHaveTextContent(text);
    const second = await row('w2');
    expect(second).toHaveTextContent('Not measured');
    expect(second).not.toHaveTextContent('0%');
    expect(columnValue('source', workflowRow())).toBe('Built with AI');
    expect(columnValue('last_status', workflowRow())).toBe('Succeeded');
    expect(columnValue('last_status', workflowRow({ last_status: '' }))).toBe('—');
  });

  it('open on a press', async () => {
    open();
    await row('w1');
    fireEvent.click(screen.getByRole('button', { name: 'open-w1' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows/w1'));
  });

  it('are run from the list, with what they ask for', async () => {
    const view = open({ Workflow: () => ({ workflow: workflow({ inputs: [input({ required: true, default_value: '' })] }) }), RunWorkflow: () => ({ runWorkflow: { __typename: 'WorkflowRun', id: 'r7' } }) });
    await menu('w1', 'Run');
    const form = await screen.findByTestId('workflow-run-form');
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(await within(form).findByText('City is required.')).toBeInTheDocument();
    fireEvent.change(within(form).getByRole('textbox', { name: /City/ }), { target: { value: 'Delhi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs/r7'));
    expect(view.sent('RunWorkflow')).toEqual({ input: { workflow_id: 'w1', inputs_json: '{"city":"Delhi"}', mode: 'LIVE' } });
  });

  it('ask for every kind of answer, and start without any', async () => {
    const inputs = [
      input({ key: 'notes', label: 'Notes', type: 'LONG_TEXT', default_value: '' }),
      input({ key: 'draft', label: 'Only drafts', type: 'BOOLEAN', default_value: 'true', help: 'Nothing is posted' }),
      input({ key: 'from', label: 'From', type: 'DATE', default_value: '2026-12-01' }),
      input({ key: 'net', label: 'Network', type: 'SELECT', default_value: 'Instagram', options: ['Instagram', 'LinkedIn'] }),
      input({ key: 'count', label: '', type: 'NUMBER', default_value: '7' }),
    ];
    const view = open({ Workflow: () => ({ workflow: workflow({ inputs }) }), RunWorkflow: () => ({ runWorkflow: { __typename: 'WorkflowRun', id: 'r7' } }) });
    await menu('w1', 'Run');
    await screen.findByTestId('workflow-run-form');
    await pick('Network', 'LinkedIn');
    fireEvent.click(screen.getByRole('switch', { name: 'Only drafts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(view.count('RunWorkflow')).toBe(1));
    const sent = view.sent('RunWorkflow') as { input: { inputs_json: string } };
    expect(JSON.parse(sent.input.inputs_json)).toEqual({ draft: false, from: '2026-12-01', net: 'LinkedIn', count: 7 });
  });

  it('are switched on and off, copied and archived', async () => {
    const view = open({ SetWorkflowStatus: () => ({ setWorkflowStatus: workflow() }), DuplicateWorkflow: () => ({ duplicateWorkflow: { __typename: 'Workflow', id: 'w3' } }) });
    await menu('w1', 'Pause');
    await waitFor(() => expect(view.sent('SetWorkflowStatus')).toEqual({ id: 'w1', status: 'PAUSED' }));
    await waitFor(() => expect(view.count('WorkflowsTable')).toBe(2));
    await menu('w2', 'Switch on');
    await waitFor(() => expect(view.sent('SetWorkflowStatus')).toEqual({ id: 'w2', status: 'ACTIVE' }));
    await menu('w1', 'Archive');
    await waitFor(() => expect(view.sent('SetWorkflowStatus')).toEqual({ id: 'w1', status: 'ARCHIVED' }));
    await menu('w1', 'Duplicate');
    expect(await screen.findByText('Copied. The copy is a draft.')).toBeInTheDocument();
    expect(view.sent('DuplicateWorkflow')).toEqual({ id: 'w1' });
  });

  it('are deleted only after a yes', async () => {
    const view = open({ DeleteWorkflow: () => ({ deleteWorkflow: true }) });
    await menu('w1', 'Delete');
    fireEvent.click(within(await dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(view.count('DeleteWorkflow')).toBe(0);
    await menu('w1', 'Delete');
    expect(await dialog()).toHaveTextContent('“Weekly social plan” is removed');
    fireEvent.click(within(await dialog()).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(view.sent('DeleteWorkflow')).toEqual({ id: 'w1' }));
    expect(await screen.findByText('Workflow deleted')).toBeInTheDocument();
  });

  it('stay listed when the server refuses, with its reason', async () => {
    const view = open({
      DeleteWorkflow: () => {
        throw new Error('A run is still going');
      },
    });
    await menu('w1', 'Delete');
    fireEvent.click(within(await dialog()).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('A run is still going')).toBeInTheDocument();
    expect(view.count('WorkflowsTable')).toBe(1);
  });

  it('are made empty, with a name of their own', async () => {
    const view = open({ CreateWorkflow: () => ({ createWorkflow: { __typename: 'Workflow', id: 'w9' } }) }, []);
    expect(await screen.findByText(/No workflows yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New workflow' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Give it a name of at least 2 characters.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Audit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows/w9'));
    expect(view.sent('CreateWorkflow')).toEqual({ input: { name: 'Audit', description: '' } });
  });

  it('are made from a template', async () => {
    const template = { __typename: 'WorkflowTemplate', key: 'social_plan', name: 'Social plan', description: 'A week of posts', area: 'Marketing', node_count: 6 };
    const view = open({ WorkflowTemplates: () => ({ workflowTemplates: [template] }), CreateWorkflowFromTemplate: () => ({ createWorkflowFromTemplate: { __typename: 'Workflow', id: 'w8' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    const card = await screen.findByTestId('workflow-template-social_plan');
    expect(card).toHaveTextContent('Steps: 6');
    fireEvent.click(within(card).getByRole('button', { name: 'Use this: Social plan' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows/w8'));
    expect(view.sent('CreateWorkflowFromTemplate')).toEqual({ key: 'social_plan' });
  });

  it('are drawn by AI from words', async () => {
    const view = open({ GenerateWorkflow: () => ({ generateWorkflow: { __typename: 'Workflow', id: 'w7' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Build with AI' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Draw it' }));
    expect(await screen.findByText('Say it in at least 10 characters.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /What should it do/ }), { target: { value: 'Every Monday plan 7 posts' } });
    fireEvent.click(screen.getByRole('button', { name: 'Draw it' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows/w7'));
    expect(view.sent('GenerateWorkflow')).toEqual({ request: 'Every Monday plan 7 posts' });
  });

  it('say it when AI could not draw one', async () => {
    open({
      GenerateWorkflow: () => {
        throw new Error('The AI limit is reached');
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Build with AI' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /What should it do/ }), { target: { value: 'Every Monday plan 7 posts' } });
    fireEvent.click(screen.getByRole('button', { name: 'Draw it' }));
    expect(await screen.findByText('The AI limit is reached')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('the runs', () => {
  it('are the history of every workflow, and a row opens one', async () => {
    const view = renderPage(<RunsPage />, { answers: { WorkflowRunsTable: () => ({ workflowRunsTable: page('WorkflowRunTablePage', [runRow(), runRow({ id: 'r2', no_output: true, trigger: 'FUTURE', finished_at: null })]) }) }, at: '/runs' });
    const first = await row('r1');
    for (const text of ['Weekly social plan', 'Succeeded', 'Live', 'By hand, Asha Rao', '7.0 s', '240']) expect(first).toHaveTextContent(text);
    expect(await row('r2')).toHaveTextContent('No output');
    expect(columnValue('no_output', runRow())).toBe('No');
    expect(columnValue('no_output', runRow({ no_output: true }))).toBe('Yes');
    expect(columnValue('status', runRow())).toBe('Succeeded');
    expect((view.sent('WorkflowRunsTable') as { query: { filters?: unknown[] } }).query.filters ?? []).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'open-r1' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs/r1'));
  });

  it('are those of one workflow when the link names it', async () => {
    const view = renderPage(<RunsPage />, { answers: { WorkflowRunsTable: () => ({ workflowRunsTable: page('WorkflowRunTablePage', []) }) }, at: '/runs?workflow=w1' });
    expect(await screen.findByText('Nothing has run yet.')).toBeInTheDocument();
    expect(JSON.stringify(view.sent('WorkflowRunsTable'))).toContain('"field":"workflow_id"');
  });
});

describe('the scheduler', () => {
  const rows = [schedule(), schedule({ id: 's2', name: '', cron: '0 9 * * 1-5', enabled: false, last_run_id: '', next_run_at: null, last_note: 'Skipped: still going' }), schedule({ id: 's3', workflow_status: 'DRAFT' })];
  const open = (answers: Answers = {}, at = '/scheduler') =>
    renderPage(<SchedulerPage />, {
      answers: {
        WorkflowSchedulesTable: () => ({ workflowSchedulesTable: page('WorkflowScheduleTablePage', rows) }),
        WorkflowsTable: () => ({ workflowsTable: page('WorkflowTablePage', [workflowRow()]) }),
        WorkflowCronPreview: () => ({ workflowCronPreview: { __typename: 'WorkflowCronPreview', timezone: 'Asia/Kolkata', next: ['2026-12-07T04:00:00.000Z'] } }),
        ...answers,
      },
      at,
    });

  it('says when each workflow runs by itself, in words', async () => {
    open();
    expect(await row('s1')).toHaveTextContent('Every week, Monday, 09:30 (Asia/Kolkata)');
    expect(await row('s2')).toHaveTextContent('0 9 * * 1-5');
    expect(await row('s2')).toHaveTextContent('Skipped: still going');
    expect(await row('s3')).toHaveTextContent('The workflow is not active');
  });

  it('makes a schedule, showing when it will run before it is saved', async () => {
    const view = open({ CreateWorkflowSchedule: () => ({ createWorkflowSchedule: schedule({ id: 's9' }) }) });
    await row('s1');
    fireEvent.click(screen.getByRole('button', { name: 'New schedule' }));
    const form = await screen.findByTestId('workflow-schedule-form');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Choose a workflow.')).toBeInTheDocument();
    await pick('Workflow', 'Weekly social plan');
    await pick('Repeats', 'Every few hours');
    fireEvent.change(within(form).getByRole('spinbutton', { name: 'Hours between runs' }), { target: { value: '6' } });
    expect(await screen.findByTestId('workflow-cron-preview')).toHaveTextContent('Asia/Kolkata');
    await waitFor(() => expect(view.sent('WorkflowCronPreview')).toEqual({ cron: '0 */6 * * *', timezone: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.sent('CreateWorkflowSchedule')).toMatchObject({ input: { workflow_id: 'w1', cron: '0 */6 * * *', timezone: null, enabled: true, max_runs: 0 } }));
    expect(await screen.findByText('Schedule saved')).toBeInTheDocument();
    await waitFor(() => expect(view.count('WorkflowSchedulesTable')).toBe(2));
  });

  it('shows only what each repeat needs', async () => {
    open();
    await row('s1');
    fireEvent.click(screen.getByRole('button', { name: 'New schedule' }));
    await screen.findByTestId('workflow-schedule-form');
    await pick('Repeats', 'Every week');
    expect(screen.getByRole('combobox', { name: 'Day of the week' })).toBeInTheDocument();
    await pick('Repeats', 'Every month');
    expect(screen.getByRole('spinbutton', { name: 'Day of the month' })).toBeInTheDocument();
    await pick('Repeats', 'Cron');
    expect(screen.getByRole('textbox', { name: 'Cron: minute hour day month weekday' })).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Day of the month' })).not.toBeInTheDocument();
    const zone = screen.getByRole('combobox', { name: 'Time zone' });
    fireEvent.focus(zone);
    fireEvent.change(zone, { target: { value: 'Asia/' } });
    fireEvent.click(await screen.findByRole('option', { name: /Kolkata|Calcutta/ }));
    expect((zone as HTMLInputElement).value).toMatch(/Kolkata|Calcutta/);
  });

  it('says why the server does not take a schedule', async () => {
    open({
      WorkflowCronPreview: () => {
        throw new Error('A workflow can be scheduled every 5 minutes at most');
      },
    });
    await row('s1');
    fireEvent.click(screen.getByRole('button', { name: 'open-s1' }));
    expect(await screen.findByText('A workflow can be scheduled every 5 minutes at most')).toBeInTheDocument();
  });

  it('changes a schedule without moving it to another workflow', async () => {
    const view = open({ UpdateWorkflowSchedule: () => ({ updateWorkflowSchedule: schedule() }), WorkflowsTable: () => ({ workflowsTable: page('WorkflowTablePage', []) }) });
    await menu('s1', 'Edit schedule');
    const form = await screen.findByTestId('workflow-schedule-form');
    expect(within(form).getByRole('combobox', { name: 'Workflow' })).toHaveTextContent('Weekly social plan');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Name' }), { target: { value: 'Monday' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.sent('UpdateWorkflowSchedule')).toMatchObject({ id: 's1', input: { workflow_id: 'w1', name: 'Monday', cron: '30 9 * * 1', timezone: 'Asia/Kolkata' } }));
  });

  it('opens a new schedule for the workflow the link names, and forgets it when closed', async () => {
    open({}, '/scheduler?workflow=w1');
    const form = await screen.findByTestId('workflow-schedule-form');
    expect(within(form).getByRole('combobox', { name: 'Workflow' })).toHaveTextContent('Weekly social plan');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/scheduler$/));
  });

  it('switches on and off, opens the last run, and deletes after a yes', async () => {
    const view = open({ SetWorkflowScheduleEnabled: ({ id, enabled }) => ({ setWorkflowScheduleEnabled: schedule({ id: String(id), enabled: Boolean(enabled) }) }), DeleteWorkflowSchedule: () => ({ deleteWorkflowSchedule: true }) });
    await menu('s1', 'Switch off');
    await waitFor(() => expect(view.sent('SetWorkflowScheduleEnabled')).toEqual({ id: 's1', enabled: false }));
    await menu('s2', 'Switch on');
    await waitFor(() => expect(view.sent('SetWorkflowScheduleEnabled')).toEqual({ id: 's2', enabled: true }));
    await menu('s2', 'Delete');
    fireEvent.click(within(await dialog()).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(view.sent('DeleteWorkflowSchedule')).toEqual({ id: 's2' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await menu('s1', 'Open the last run');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs/r1'));
  });
});

describe('the approvals', () => {
  const open = (rows = [approval()], answers: Answers = {}, at = '/approvals') => renderPage(<ApprovalsPage />, { answers: { WorkflowApprovalsTable: () => ({ workflowApprovalsTable: page('WorkflowApprovalTablePage', rows) }), ...answers }, at });
  const openFirst = async (id = 'a1') => {
    await row(id);
    fireEvent.click(screen.getByRole('button', { name: `open-${id}` }));
    return screen.findByTestId('workflow-approval');
  };

  it('lists what waits, and everything on the other tab', async () => {
    const view = open();
    expect(await row('a1')).toHaveTextContent('Save 7 drafts?');
    expect(JSON.stringify(view.sent('WorkflowApprovalsTable'))).toContain('PENDING');
    expect(columnValue('status', approval())).toBe('Waiting');
    expect(columnValue('decided_by_name', approval())).toBe('—');
    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() => expect(JSON.stringify(view.sent('WorkflowApprovalsTable'))).not.toContain('PENDING'));
  });

  it('shows exactly what would run, and takes a yes with a note', async () => {
    const view = open([approval()], { DecideWorkflowApproval: () => ({ decideWorkflowApproval: approval({ status: 'APPROVED' }) }) });
    const drawer = await openFirst();
    expect(drawer).toHaveTextContent('Exactly this runs when you approve');
    expect(drawer).toHaveTextContent('"title": "Yoga"');
    expect(within(drawer).getByRole('link', { name: 'Open the run' })).toHaveAttribute('href', '/runs/r1');
    fireEvent.change(within(drawer).getByRole('textbox', { name: 'Note' }), { target: { value: 'Looks good' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(view.sent('DecideWorkflowApproval')).toEqual({ id: 'a1', input: { approve: true, choice: null, note: 'Looks good' } }));
    expect(await screen.findByText('Answered. The run goes on.')).toBeInTheDocument();
    await waitFor(() => expect(view.count('WorkflowApprovalsTable')).toBe(2));
  });

  it('asks which, and takes a no without one', async () => {
    const view = open([approval({ kind: 'DECISION', options: [{ key: 'reel', label: 'A reel' }, { key: 'post', label: '' }], tool: '', message: '', risk: '' })], { DecideWorkflowApproval: () => ({ decideWorkflowApproval: approval({ status: 'REJECTED' }) }) });
    const drawer = await openFirst();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Approve' }));
    expect(await within(drawer).findByText('This is required.')).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(view.sent('DecideWorkflowApproval')).toEqual({ id: 'a1', input: { approve: false, choice: null, note: '' } }));
  });

  it('one that was answered only says by whom', async () => {
    open([approval({ status: 'REJECTED', decided_by_name: 'Asha Rao', note: 'Too many' }), approval({ id: 'a2', status: 'EXPIRED' })]);
    const drawer = await openFirst();
    expect(drawer).toHaveTextContent('Answered by Asha Rao: Too many');
    expect(within(drawer).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('workflow-approval')).not.toBeInTheDocument());
  });
});

describe('the agentic decision logs', () => {
  const open = (answers: Answers = {}, at = '/decisions') =>
    renderPage(<DecisionsPage />, {
      answers: {
        WorkflowDecisionsTable: () => ({ workflowDecisionsTable: page('WorkflowDecisionTablePage', [decision(), decision({ id: 'd2', verdict: 'WRONG', lesson: 'Never on Sundays', reviewed_by_name: 'Asha Rao', made_by: 'FUTURE', model: '', options: [], reasoning: '', choice_label: '', confidence: null })]) }),
        WorkflowLessonsTable: () => ({ workflowLessonsTable: page('WorkflowLessonTablePage', [lesson(), lesson({ id: 'l2', workflow_id: '', workflow_name: '', active: false, created_by_name: '' })]) }),
        WorkflowsTable: () => ({ workflowsTable: page('WorkflowTablePage', [workflowRow({ id: 'w2', name: 'Find leads' })]) }),
        ...answers,
      },
      at,
    });

  it('list every choice AI made, how sure it was, and whether it was right', async () => {
    open();
    const first = await row('d1');
    for (const text of ['Is the plan good enough?', 'Go on', '90%', 'AI', 'Not reviewed']) expect(first).toHaveTextContent(text);
    expect(await row('d2')).toHaveTextContent('Wrong');
    expect(columnValue('choice_label', decision({ choice_label: '' }))).toBe('go');
  });

  it('say why, and take what it should have done and what to do next time', async () => {
    const view = open({ ReviewWorkflowDecision: () => ({ reviewWorkflowDecision: { __typename: 'WorkflowDecision', id: 'd1', verdict: 'WRONG', better_choice: 'again', lesson: 'Check for repeats', reviewed_by_name: 'Asha Rao' } }) });
    await row('d1');
    fireEvent.click(screen.getByRole('button', { name: 'open-d1' }));
    const drawer = await screen.findByTestId('workflow-decision');
    expect(drawer).toHaveTextContent('Seven posts, no repeats');
    expect(drawer).toHaveTextContent('It could choose: go, again');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Wrong' }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect(await within(drawer).findByText('Say what should have been done, or what to do next time.')).toBeInTheDocument();
    fireEvent.change(within(drawer).getByRole('textbox', { name: 'What should have been done?' }), { target: { value: 'again' } });
    fireEvent.change(within(drawer).getByRole('textbox', { name: 'What should it do next time?' }), { target: { value: 'Check for repeats' } });
    fireEvent.click(within(drawer).getByRole('switch', { name: 'For every workflow' }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.sent('ReviewWorkflowDecision')).toEqual({ id: 'd1', input: { verdict: 'WRONG', better_choice: 'again', lesson: 'Check for repeats', everywhere: true } }));
    await waitFor(() => expect(view.count('WorkflowDecisionsTable')).toBe(2));
  });

  it('show what was already said about one', async () => {
    open();
    await row('d2');
    fireEvent.click(screen.getByRole('button', { name: 'open-d2' }));
    const drawer = await screen.findByTestId('workflow-decision');
    expect(drawer).toHaveTextContent('Reviewed by Asha Rao');
    expect(drawer).toHaveTextContent('Chose: go');
    expect(within(drawer).getByRole('textbox', { name: 'What should it do next time?' })).toHaveValue('Never on Sundays');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('workflow-decision')).not.toBeInTheDocument());
  });

  it('keep the lessons AI is told, written, changed and deleted here', async () => {
    const view = open({ CreateWorkflowLesson: () => ({ createWorkflowLesson: { __typename: 'WorkflowLesson', id: 'l9' } }), UpdateWorkflowLesson: () => ({ updateWorkflowLesson: { __typename: 'WorkflowLesson', id: 'l1', text: 'x', active: true } }), DeleteWorkflowLesson: () => ({ deleteWorkflowLesson: true }) });
    await row('d1');
    fireEvent.click(screen.getByRole('tab', { name: 'Lessons' }));
    expect(await row('l1')).toHaveTextContent('Never post on Sundays');
    expect(await row('l2')).toHaveTextContent('Every workflow');
    fireEvent.click(screen.getByRole('button', { name: 'New lesson' }));
    await screen.findByTestId('workflow-lesson-form');
    expect(screen.getByRole('switch', { name: 'Told to AI' })).toHaveAccessibleDescription('Off: the lesson is kept, but AI is not told it.');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Write at least 5 characters.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Lesson' }), { target: { value: 'Prefer reels' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.sent('CreateWorkflowLesson')).toEqual({ input: { text: 'Prefer reels', active: true, workflow_id: null, node_id: null } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await menu('l1', 'Edit lesson');
    const form = await screen.findByTestId('workflow-lesson-form');
    expect(within(form).getByRole('combobox', { name: /Workflow/ })).toHaveTextContent('Weekly social plan');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Lesson' }), { target: { value: 'Never on Sundays or Mondays' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.sent('UpdateWorkflowLesson')).toEqual({ id: 'l1', input: { text: 'Never on Sundays or Mondays', active: true, workflow_id: 'w1', node_id: 'pick' } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await menu('l2', 'Delete');
    fireEvent.click(within(await dialog()).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(view.sent('DeleteWorkflowLesson')).toEqual({ id: 'l2' }));
    expect(await screen.findByText('Lesson deleted')).toBeInTheDocument();
  });
});
