import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { canvas } from '../../mocks/canvas';
import { run, step, STEPS } from '../../mocks/fixtures';
import { renderPage, type Answers } from '../../testkit';
import type { Run } from '../../../src/lib/types';

vi.mock('../../../src/canvas/FlowCanvas', () => import('../../mocks/canvas'));

import RunPage from '../../../src/pages/run/RunPage';

const show = async (over: Partial<Run> = {}, answers: Answers = {}) => {
  const view = renderPage(<RunPage />, { answers: { WorkflowRun: () => ({ workflowRun: run(over) }), ...answers }, at: '/runs/r1', path: '/runs/:runId' });
  await screen.findByTestId('workflow-run');
  return view;
};

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  canvas.props = null;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a run', () => {
  it('shows how it ended, how long it worked, and what each step did on the canvas', async () => {
    await show();
    expect(screen.getByRole('heading', { level: 1, name: 'Weekly social plan' })).toBeInTheDocument();
    expect(screen.getByTestId('workflow-run-status')).toHaveTextContent('Succeeded');
    expect(screen.getByTestId('workflow-run-time')).toHaveTextContent('Working time: 7.0 s');
    const summary = screen.getByTestId('workflow-run-summary');
    expect(summary).toHaveTextContent('Steps: 3 of 4');
    expect(summary).toHaveTextContent('Tool calls: 1');
    expect(summary).toHaveTextContent('By hand, Asha Rao');
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'SUCCEEDED');
    expect(screen.getByTestId('node-save')).toHaveAttribute('data-live', 'NOT_RUN');
    expect([...canvas.props!.taken!]).toEqual(['start:next:plan', 'plan:next:pick']);
    expect(canvas.props!.edit).toBeUndefined();
  });

  it('lists every step with what it was given and answered; a step on the canvas shows only its own', async () => {
    await show();
    const list = screen.getByTestId('workflow-run-steps');
    expect(within(list).getAllByTestId('workflow-step-card')).toHaveLength(3);
    fireEvent.click(screen.getByTestId('node-plan'));
    expect(await screen.findByText(/Monday: yoga/)).toBeInTheDocument();
    expect(screen.getAllByTestId('workflow-step-card')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('node-save'));
    expect(screen.getByText('This step has not run yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'nothing' }));
    expect(screen.getAllByTestId('workflow-step-card')).toHaveLength(3);
  });

  it('keeps an agent’s own actions under it', async () => {
    await show({ steps: [...STEPS, step({ id: 'ag', key: 'agent', node_id: 'agent', kind: 'ai_agent', title: 'Agent', started_at: '2026-12-01T09:00:08.000Z' }), step({ id: 'ag1', key: 'agent#1', node_id: 'agent', parent_key: 'agent', title: 'Searched leads', tool: 'crm_search_leads' })] });
    const cards = screen.getAllByTestId('workflow-step-card').map((card) => card.textContent);
    expect(cards).toHaveLength(5);
    expect(cards[4]).toContain('Searched leads');
  });

  it('shows its output and what it was started with', async () => {
    await show();
    fireEvent.click(screen.getByRole('tab', { name: 'Output' }));
    expect(await screen.findByText(/"saved": 7/)).toBeInTheDocument();
    expect(screen.getByText(/"city": "Lucknow"/)).toBeInTheDocument();
  });

  it('says so when it brought nothing back, or too much to show', async () => {
    await show({ no_output: true, output_json: 'null', message: 'Nothing to post', output_cut: true });
    fireEvent.click(screen.getByRole('tab', { name: 'Output' }));
    expect(await screen.findByText('It ended well but brought nothing back.')).toBeInTheDocument();
    expect(screen.getByText('Nothing to post')).toBeInTheDocument();
    expect(screen.getByText('Cut to keep the page fast.')).toBeInTheDocument();
  });

  it('a path that names none goes back to the list, and one that is gone says so', async () => {
    renderPage(<RunPage />, { at: '/none', path: '/none' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs'));
  });

  it('that cannot be read says why', async () => {
    renderPage(<RunPage />, {
      answers: {
        WorkflowRun: () => {
          throw new Error('This run is not there any more');
        },
      },
      at: '/runs/r1',
      path: '/runs/:runId',
    });
    expect(await screen.findByText('This run is not there any more')).toBeInTheDocument();
  });
});

describe('a run that is going', () => {
  const going = { status: 'RUNNING' as const, finished_at: null, output_json: 'null', steps: [STEPS[0], step({ status: 'RUNNING', finished_at: null, exit: '', duration_ms: 0 })] };

  it('is read again while it works, and shows where it is', async () => {
    let runs = 0;
    const view = await show(going, {
      WorkflowRun: () => {
        runs += 1;
        return { workflowRun: runs < 2 ? run({ ...going, active_ms: 1200 }) : run({ active_ms: 7000 }) };
      },
    });
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'RUNNING');
    expect([...canvas.props!.active!]).toEqual(['plan']);
    expect(screen.getByRole('progressbar', { name: 'Steps: 1 of 4' })).toBeInTheDocument();
    expect(screen.queryByTestId('workflow-rating-form')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('workflow-run-status')).toHaveTextContent('Succeeded'), { timeout: 4000 });
    expect(view.count('WorkflowRun')).toBe(2);
    expect(screen.getByTestId('workflow-run-time')).toHaveTextContent('7.0 s');
    expect(screen.getByTestId('workflow-rating-form')).toBeInTheDocument();
  });

  it('is paused and carried on', async () => {
    const view = await show(going, {
      PauseWorkflowRun: () => ({ pauseWorkflowRun: run({ ...going, control: 'PAUSE' }) }),
      ResumeWorkflowRun: () => ({ resumeWorkflowRun: run(going) }),
      WorkflowRun: () => ({ workflowRun: run(going) }),
    });
    press('Pause');
    expect(await screen.findByText('Pausing…')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled());
    press('Resume');
    await waitFor(() => expect(view.sent('ResumeWorkflowRun')).toEqual({ id: 'r1' }));
  });

  it.each([
    ['Stop now', 'NOW'],
    ['Stop after this step', 'AFTER_STEP'],
  ])('%s asks first', async (name, mode) => {
    const view = await show(going, { StopWorkflowRun: () => ({ stopWorkflowRun: run({ ...going, control: 'STOP' }) }), WorkflowRun: () => ({ workflowRun: run(going) }) });
    press(name);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('What it already changed stays.');
    fireEvent.click(within(dialog).getByRole('button', { name }));
    await waitFor(() => expect(view.sent('StopWorkflowRun')).toEqual({ id: 'r1', mode }));
    expect(await screen.findByText('Stopping…')).toBeInTheDocument();
  });

  it('says what it waits for, and since when', async () => {
    await show({ status: 'WAITING', wait_kind: 'APPROVAL', steps: [] });
    expect(screen.getByText(/Waits for an approval/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open approvals' })).toHaveAttribute('href', '/approvals');
    expect(screen.getByText('No step has run yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('workflow-replay')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Output' }));
    expect(await screen.findByText(/"saved": 7/)).toBeInTheDocument();
  });

  it('says when it goes on by itself', async () => {
    await show({ status: 'PAUSED', wait_kind: 'DELAY', resume_at: '2026-12-02T03:30:00.000Z', output_json: 'null' });
    expect(screen.getByText(/Waits for its time\. Resumes/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Output' }));
    expect(await screen.findByText('No output yet.')).toBeInTheDocument();
  });
});

describe('a run that ended', () => {
  const failed = { status: 'FAILED' as const, error_message: 'The post was refused', error_node_id: 'save', changes: 2 };

  it('is carried on from the failed step, or past it', async () => {
    const view = await show(failed, { RetryWorkflowRun: () => ({ retryWorkflowRun: run(failed) }) });
    expect(screen.getByText(/Failed at Save drafts: The post was refused|Failed at Save drafts/)).toBeInTheDocument();
    press('Try the failed step again');
    await waitFor(() => expect(view.sent('RetryWorkflowRun')).toEqual({ id: 'r1', mode: 'RETRY' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Go on without it' })).toBeEnabled());
    press('Go on without it');
    await waitFor(() => expect(view.sent('RetryWorkflowRun')).toEqual({ id: 'r1', mode: 'SKIP' }));
  });

  it('is run again, as a new run', async () => {
    const view = await show({}, { RerunWorkflow: () => ({ rerunWorkflow: { __typename: 'WorkflowRun', id: 'r2' } }) });
    press('Run again');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/runs/r2'));
    expect(view.sent('RerunWorkflow')).toEqual({ run_id: 'r1' });
  });

  it('shows what can be taken back before anything is', async () => {
    const undo = (id: string, possible: boolean) => ({ __typename: 'WorkflowUndoStep', step_id: id, title: `Post ${id}`, tool: 'x', possible, undo_tool: possible ? 'marketing_delete_social_post' : '', message: possible ? '' : 'Nothing takes this back' });
    const view = await show(failed, {
      WorkflowRunRevertPlan: () => ({ workflowRunRevertPlan: [undo('a', true), undo('b', false)] }),
      RevertWorkflowRun: () => ({ revertWorkflowRun: run({ ...failed, revert_status: 'PARTIAL', reverted_by_name: 'Asha Rao' }) }),
    });
    press('Take changes back');
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Taken back with marketing_delete_social_post')).toBeInTheDocument();
    expect(within(dialog).getByText('Nothing takes this back')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Take back 1' }));
    expect(await screen.findByText('Some changes were taken back by Asha Rao')).toBeInTheDocument();
    expect(view.sent('RevertWorkflowRun')).toEqual({ id: 'r1' });
    expect(screen.queryByRole('button', { name: 'Try the failed step again' })).not.toBeInTheDocument();
  });

  it('that changed nothing has nothing to take back', async () => {
    await show({ changes: 1 }, { WorkflowRunRevertPlan: () => ({ workflowRunRevertPlan: [] }) });
    press('Take changes back');
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('This run changed nothing.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Take back 0' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each([
    ['REVERTED', 'Changes taken back by Asha Rao'],
    ['FAILED', 'The changes could not be taken back'],
  ])('whose changes are %s says so', async (status, text) => {
    await show({ revert_status: status, reverted_by_name: 'Asha Rao' });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('is rated, once', async () => {
    const view = await show({}, { RateWorkflow: () => ({ rateWorkflow: { __typename: 'WorkflowRating', id: 'rt1', stars: 4 } }) });
    const form = screen.getByTestId('workflow-rating-form');
    fireEvent.click(within(form).getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(within(form).getAllByText('How good was this run?')).toHaveLength(2));
    fireEvent.click(within(form).getByLabelText('Stars: 4'));
    fireEvent.change(within(form).getByRole('textbox'), { target: { value: 'Shorter posts' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/It counts towards the score/)).toBeInTheDocument();
    expect(view.sent('RateWorkflow')).toEqual({ input: { workflow_id: 'w1', run_id: 'r1', stars: 4, comment: 'Shorter posts' } });
  });

  it('a test run is not rated', async () => {
    await show({ mode: 'TEST' });
    expect(screen.queryByTestId('workflow-rating-form')).not.toBeInTheDocument();
    expect(screen.getByText('Test')).toBeInTheDocument();
  });

  it('is deleted only after a yes, and its workflow can be edited from here', async () => {
    const view = await show({}, { DeleteWorkflowRun: () => ({ deleteWorkflowRun: true }) });
    press('More actions');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete run' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/runs$/));
    expect(view.sent('DeleteWorkflowRun')).toEqual({ id: 'r1' });
  });

  it('leads to its workflow and back to the list', async () => {
    await show();
    press('More actions');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit workflow' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/workflows/w1'));
  });

  it('goes back to the list, and full screen', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'full' }));
    expect(screen.getByTestId('workflow-canvas')).toHaveAttribute('data-full', 'true');
    press('All runs');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/runs$/));
  });
});

describe('the replay', () => {
  it('plays the run again from its start, at a chosen speed, and stops at its end', async () => {
    await show();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    press('Play');
    expect(screen.getByTestId('node-start')).toHaveAttribute('data-live', 'NOT_RUN');
    act(() => void vi.advanceTimersByTime(700));
    expect(screen.getByTestId('node-start')).toHaveAttribute('data-live', 'RUNNING');
    act(() => void vi.advanceTimersByTime(700 * 2));
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'RUNNING');
    press('Pause replay');
    act(() => void vi.advanceTimersByTime(7000));
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'RUNNING');
    press('Play');
    act(() => void vi.advanceTimersByTime(700 * 10));
    expect(screen.getByTestId('node-pick')).toHaveAttribute('data-live', 'SUCCEEDED');
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('goes to any moment, and back to now', async () => {
    await show();
    fireEvent.change(screen.getByRole('slider', { name: 'Position' }), { target: { value: 1 } });
    expect(screen.getByTestId('node-start')).toHaveAttribute('data-live', 'RUNNING');
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'NOT_RUN');
    press('Show now');
    expect(screen.getByTestId('node-plan')).toHaveAttribute('data-live', 'SUCCEEDED');
    expect(screen.getByRole('button', { name: 'Show now' })).toBeDisabled();
  });

  it('plays faster', async () => {
    await show();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Speed' }));
    fireEvent.click(await screen.findByRole('option', { name: '4x' }));
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    press('Play');
    act(() => void vi.advanceTimersByTime(350));
    expect(screen.getByTestId('node-start')).toHaveAttribute('data-live', 'SUCCEEDED');
  });
});

describe('one execution of a step', () => {
  const broken = step({
    id: 'x',
    key: 'save',
    node_id: 'save',
    title: '',
    kind: 'tool',
    status: 'INTERRUPTED',
    attempts: 3,
    exit: 'custom',
    tool: 'marketing_create_social_post',
    changed: true,
    simulated: true,
    no_output: true,
    reason: 'It had to go out today',
    error_message: 'The server went away',
    child_run_id: 'r5',
    output_cut: true,
    revert: { status: 'NOT_POSSIBLE', tool: '', message: 'Nothing takes this back' },
  });

  it('says everything that happened', async () => {
    await show({ steps: [broken] });
    fireEvent.click(screen.getByTestId('node-save'));
    const card = await screen.findByTestId('workflow-step-card');
    expect(card).toHaveTextContent('Duncit action');
    for (const text of ['Tries: 3', 'Left by custom', 'Changed data', 'No output', 'It had to go out today', 'The server went away', 'Only described: this was a test run.', 'Nothing takes this back']) expect(card).toHaveTextContent(text);
    expect(card).toHaveTextContent('Check the data first');
    expect(within(card).getByRole('link', { name: 'Open its run' })).toHaveAttribute('href', '/runs/r5');
  });

  it('shows the whole of what was cut', async () => {
    const view = await show({ steps: [broken] }, { WorkflowRunStep: () => ({ workflowRunStep: { __typename: 'WorkflowRunStep', id: 'x', input_json: '{"whole":1}', output_json: '{"all":2}', output_cut: false } }) });
    fireEvent.click(screen.getByTestId('node-save'));
    fireEvent.click(await screen.findByRole('button', { name: 'Show everything' }));
    expect(await screen.findByText(/"whole": 1/)).toBeInTheDocument();
    expect(view.sent('WorkflowRunStep')).toEqual({ id: 'x' });
    expect(screen.queryByRole('button', { name: 'Show everything' })).not.toBeInTheDocument();
  });

  it('says so when that cannot be read', async () => {
    await show(
      { steps: [broken] },
      {
        WorkflowRunStep: () => {
          throw new Error('This step is gone');
        },
      }
    );
    fireEvent.click(screen.getByTestId('node-save'));
    fireEvent.click(await screen.findByRole('button', { name: 'Show everything' }));
    expect(await screen.findByText('This step is gone')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Show everything' })).toBeEnabled());
  });
});
