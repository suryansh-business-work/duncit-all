import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { STEP_ACTION_KEY } from '../../src/pages/app-web-simulator/scenarios/labels';
import ActivityPanels from '../../src/pages/app-web-simulator/launch/workspace/panels/ActivityPanels';
import { stepDetail } from '../../src/pages/app-web-simulator/launch/workspace/panels/steps/StepsPanel';
import { BLANK_STEP, STEP_CHOICES, stepSchema, toStep } from '../../src/pages/app-web-simulator/launch/workspace/panels/steps/step/step.types';
import type { LiveEvent } from '../../src/pages/app-web-simulator/launch/workspace/live/useLiveSession';
import { ALL_PERMISSIONS, accessAnswer, answerDialog, fakeServer, pick, refuse, renderSimulator, workspaceSession, type Answer } from '../mocks/simulator.mock';

const event = (seq: number, category: string, type: string, data: LiveEvent['data'] = {}): LiveEvent => ({ seq, at: '2026-12-01T09:00:00.000Z', category, type, actor: 'AI', data });

const EVENTS = [
  event(1, 'SESSION', 'NAVIGATED', { url: '/pods' }),
  event(2, 'INTERACTION', 'CLICK', { role: 'button', name: '<b>Book</b>' }),
  event(3, 'CONSOLE', 'ERROR', { text: 'Boom' }),
  event(4, 'NETWORK', 'RESPONSE', { method: 'GET', status: 200 }),
];

const RIGHTS = { mine: true, blocked: '', steps: true, interact: true, screenshot: true, close: true, takeOver: false, giveBack: false, signIn: false, record: true };

const runOf = (over: Record<string, unknown> = {}) => ({
  simulatorExecution: {
    __typename: 'SimulatorScenarioRun',
    id: 'run1',
    scenario_id: 'sc1',
    scenario_name: 'Book a pod',
    version: 3,
    session_id: 's1',
    recording_id: '',
    started_by: 'HUMAN',
    status: 'RUNNING',
    total_steps: 4,
    done_steps: 1,
    steps: [{ __typename: 'SimulatorRunStep', index: 0, action: 'CLICK', ok: true, duration_ms: 10, code: '', message: '', attempts: 1, note: '' }],
    failed_step: -1,
    error_code: '',
    error_message: '',
    started_at: '2026-12-01T09:00:00.000Z',
    finished_at: null,
    ...over,
  },
});

const scenario = (over: Record<string, unknown> = {}) => ({ __typename: 'SimulatorScenario', id: 'sc1', name: 'Book a pod', record: true, ...over });
const scenarios = (rows: unknown[]) => ({ simulatorScenariosTable: { __typename: 'SimulatorScenarioPage', rows } });

/** What a step is called: the scenario pages own these words. */
const actionName = (action: string): string => renderHook(() => useTranslation()).result.current.t(STEP_ACTION_KEY[action]);

interface Options {
  events?: LiveEvent[];
  rights?: Record<string, unknown>;
  session?: Record<string, unknown>;
  runSteps?: ReturnType<typeof vi.fn>;
  running?: boolean;
  over?: Record<string, Answer>;
}

function start(tab: string, { events = EVENTS, rights = {}, session = {}, runSteps = vi.fn().mockResolvedValue([]), running = false, over = {} }: Options = {}) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorSnapshot: { simulatorSnapshot: { __typename: 'SimulatorSnapshot', url: 'https://x/pods', title: 'Pods', snapshot: '- button "Book" [ref=e12]', truncated: false } },
    TechSimulatorRunnableScenarios: scenarios([scenario(), scenario({ id: 'sc2', name: 'Cancel a pod', record: false })]),
    TechSimulatorExecuteScenario: { executeSimulatorScenario: { __typename: 'SimulatorScenarioRun', id: 'run1' } },
    TechSimulatorExecution: runOf(),
    TechSimulatorCancelExecution: { cancelSimulatorExecution: { __typename: 'SimulatorScenarioRun', id: 'run1', status: 'CANCELLED' } },
    ...over,
  });
  renderSimulator(
    <ActivityPanels session={workspaceSession(session) as never} rights={{ ...RIGHTS, ...rights }} events={events} steps={{ runSteps: runSteps as never, running }} />,
    server,
    { path: '/w', at: `/w?selectedtab=${tab}` },
  );
  return { server, runSteps };
}

beforeEach(() => {
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the live lists', () => {
  it('show activity newest first, without what the page wrote or asked for', () => {
    start('activity');
    const lines = within(screen.getByRole('log', { name: 'Activity' })).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent)).toEqual([
      `CLICK${formatDateTime('2026-12-01T09:00:00.000Z')}, AIrole: button · name: <b>Book</b>`,
      `NAVIGATED${formatDateTime('2026-12-01T09:00:00.000Z')}, AIurl: /pods`,
    ]);
    // Text from a page is shown, never run.
    expect(document.querySelector('b')).toBeNull();
  });

  it('keep the console and the network apart', async () => {
    start('console');
    expect(within(screen.getByRole('log', { name: 'Console' })).getByRole('listitem')).toHaveTextContent('text: Boom');
    fireEvent.click(screen.getByTestId('simulator-panel-network'));
    expect(within(await screen.findByRole('log', { name: 'Network' })).getByRole('listitem')).toHaveTextContent('method: GET · status: 200');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', screen.getByTestId('simulator-panel-network').id);
  });

  it.each([
    ['activity', 'Nothing has happened yet'],
    ['console', 'The page has written nothing to its console'],
    ['network', 'The page has asked for nothing yet'],
  ])('say when %s has nothing', (tab, title) => {
    start(tab, { events: [] });
    expect(screen.getByText(title)).toBeInTheDocument();
  });

  it('are all that is offered to somebody who may only watch, whatever the address says', () => {
    start('steps', { rights: { steps: false, interact: false } });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Activity', 'Console', 'Network']);
    expect(screen.getByRole('log', { name: 'Activity' })).toBeInTheDocument();
  });
});

describe('the snapshot', () => {
  it('reads the page as text when asked, and again when asked again', async () => {
    const { server } = start('snapshot');
    expect(screen.getByText('The page as text')).toBeInTheDocument();
    expect(server.calls('TechSimulatorSnapshot')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Read the page' }));
    expect(await screen.findByText('- button "Book" [ref=e12]')).toBeInTheDocument();
    expect(screen.getByText('Pods')).toBeInTheDocument();
    server.answers.TechSimulatorSnapshot = { simulatorSnapshot: { __typename: 'SimulatorSnapshot', url: 'https://x/long', title: '', snapshot: '- heading "Long"', truncated: true } };
    fireEvent.click(screen.getByRole('button', { name: 'Read the page' }));
    expect(await screen.findByText('- heading "Long"')).toBeInTheDocument();
    expect(screen.getByText('https://x/long')).toBeInTheDocument();
    expect(screen.getByText('The page is long. Only its beginning is shown.')).toBeInTheDocument();
  });

  it('shows why the page could not be read', async () => {
    start('snapshot', { over: { TechSimulatorSnapshot: refuse('The privacy guard is not ready on this page yet') } });
    fireEvent.click(screen.getByRole('button', { name: 'Read the page' }));
    expect(await screen.findByText('The privacy guard is not ready on this page yet')).toBeInTheDocument();
    expect(screen.getByText('The page as text')).toBeInTheDocument();
  });
});

describe('running a scenario', () => {
  const run = () => fireEvent.click(screen.getByRole('button', { name: 'Run scenario' }));

  it('offers the active ones of this application and environment only', async () => {
    const { server } = start('scenario');
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    expect(server.calls('TechSimulatorRunnableScenarios')[0].query).toMatchObject({
      sort_by: 'name',
      filters: [
        { field: 'application_key', op: 'eq', value: 'mweb' },
        { field: 'environment', op: 'eq', value: 'STAGING' },
        { field: 'status', op: 'eq', value: 'ACTIVE' },
      ],
    });
    run();
    expect(await screen.findByText('Choose a scenario.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorExecuteScenario')).toEqual([]);
  });

  it('starts it in this session, recorded as it says unless the person says otherwise, and follows it to the end', async () => {
    const { server } = start('scenario');
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Record this run' })).toBeChecked());
    expect(screen.getByRole('switch', { name: 'Record this run' })).toHaveAccessibleDescription(
      'Set by the scenario you choose. Change it for this run only.',
    );
    await pick('Scenario', 'Cancel a pod');
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Record this run' })).not.toBeChecked());
    await pick('Scenario', 'Book a pod');
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Record this run' })).toBeChecked());
    fireEvent.click(screen.getByRole('switch', { name: 'Record this run' }));
    run();
    expect(await screen.findByText('1 of 4 steps')).toBeInTheDocument();
    expect(server.calls('TechSimulatorExecuteScenario')).toEqual([{ input: { scenario_id: 'sc1', session_id: 's1', record: false, confirm_production: false } }]);
    expect(screen.getByRole('progressbar', { name: 'Steps done' })).toHaveAttribute('aria-valuenow', '25');

    server.answers.TechSimulatorExecution = runOf({ status: 'PASSED', done_steps: 4 });
    expect(await screen.findByText('4 of 4 steps', undefined, { timeout: 5_000 })).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop the run' })).not.toBeInTheDocument();

    // Looking at another panel does not lose the run.
    fireEvent.click(screen.getByTestId('simulator-panel-activity'));
    fireEvent.click(screen.getByTestId('simulator-panel-scenario'));
    expect(await screen.findByText('4 of 4 steps')).toBeInTheDocument();
  });

  it('can be stopped', async () => {
    const { server } = start('scenario');
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    run();
    fireEvent.click(await screen.findByRole('button', { name: 'Stop the run' }));
    expect(await screen.findByText('The run stops after the step it is on.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorCancelExecution')).toEqual([{ id: 'run1' }]);
  });

  it.each([
    [{ error_message: 'The button was not found', error_code: 'TIMEOUT' }, 'The button was not found'],
    [{ error_message: '', error_code: 'TIMEOUT' }, 'TIMEOUT'],
  ])('says why it failed (%#)', async (over, expected) => {
    start('scenario', { over: { TechSimulatorExecution: runOf({ status: 'FAILED', total_steps: 0, done_steps: 0, steps: [], ...over }) } });
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    run();
    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Steps done' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('shows the server’s refusal, and follows nothing', async () => {
    const { server } = start('scenario', { over: { TechSimulatorExecuteScenario: refuse('Fix the scenario first: it would fail before its first step.') } });
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    run();
    expect(await screen.findByText('Fix the scenario first: it would fail before its first step.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorExecution')).toEqual([]);
  });

  it('shows why a run could not be followed', async () => {
    start('scenario', { over: { TechSimulatorExecution: refuse('That run no longer exists.') } });
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    run();
    expect(await screen.findByText('That run no longer exists.')).toBeInTheDocument();
  });

  it('asks before running on production', async () => {
    const { server } = start('scenario', { session: { environment: 'PRODUCTION' } });
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Cancel a pod');
    run();
    await answerDialog('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.calls('TechSimulatorExecuteScenario')).toEqual([]);
    run();
    await answerDialog('Run scenario');
    await waitFor(() => expect(server.calls('TechSimulatorExecuteScenario')).toEqual([{ input: { scenario_id: 'sc2', session_id: 's1', record: false, confirm_production: true } }]));
  });

  it('never records for somebody who may not', async () => {
    const { server } = start('scenario', { over: { TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.recordings.create')) } });
    await screen.findByRole('form', { name: 'Run a scenario in this session' });
    await pick('Scenario', 'Book a pod');
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'Record this run' })).not.toBeInTheDocument());
    run();
    await waitFor(() => expect(server.calls('TechSimulatorExecuteScenario')[0].input.record).toBe(false));
  });

  it('leads to the scenarios when there is none', async () => {
    start('scenario', { over: { TechSimulatorRunnableScenarios: scenarios([]) } });
    expect(await screen.findByText('No scenario to run')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Automation & Scenarios' })).toHaveAttribute('href', '/app-web-simulator/scenarios');
  });

  it('shows why they could not be read', async () => {
    start('scenario', { over: { TechSimulatorRunnableScenarios: refuse('The scenarios are not answering.') } });
    expect(await screen.findByText('The scenarios are not answering.')).toBeInTheDocument();
  });
});

describe('writing steps', () => {
  const add = () => fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
  const listed = () => within(screen.getByRole('list', { name: 'Steps to run' })).queryAllByRole('listitem');

  it('asks for what the step needs', async () => {
    start('steps');
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: '' } });
    add();
    expect(await screen.findByText('Write the element’s role.')).toBeInTheDocument();
    expect(screen.getByText('Write what the element is called.')).toBeInTheDocument();
    await pick('Action', actionName('FILL'));
    add();
    expect(await screen.findByText('Write a value.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'a'.repeat(201) } });
    expect(await screen.findByText('That is too long.')).toBeInTheDocument();
    expect(listed()).toHaveLength(0);
  });

  it('runs them in order and shows how each went', async () => {
    const runSteps = vi.fn().mockResolvedValue([
      { index: 0, action: 'CLICK', ok: true, code: '', message: '', duration_ms: 1 },
      { index: 1, action: 'SWIPE', ok: false, code: 'TIMEOUT', message: 'It took too long', duration_ms: 1 },
      { index: 2, action: 'BACK', ok: false, code: 'NO_SUCH_TAB', message: '', duration_ms: 1 },
    ]);
    start('steps', { runSteps });
    expect(screen.getByRole('button', { name: 'Run steps' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'Book' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).toHaveTextContent(`1. ${actionName('CLICK')}`);
    expect(listed()[0]).toHaveTextContent('button · Book');
    await pick('Action', actionName('SWIPE'));
    await pick('Direction', 'Left');
    add();
    await waitFor(() => expect(listed()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Run steps' }));
    expect(await screen.findByText('It took too long')).toBeInTheDocument();
    expect(runSteps).toHaveBeenCalledWith([
      { action: 'CLICK', target: { role: 'button', name: 'Book' } },
      { action: 'SWIPE', direction: 'LEFT' },
    ]);
    expect(screen.getByTitle('OK')).toBeInTheDocument();
    expect(screen.getAllByTitle('Failed')).toHaveLength(2);
    expect(screen.getByText('NO_SUCH_TAB')).toBeInTheDocument();
  });

  it('names an element by test id or by its text, and a value by what it is', async () => {
    const { runSteps } = start('steps');
    await pick('Find the element by', 'Test id');
    expect(screen.queryByLabelText('Role')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Test id'), { target: { value: 'book-now' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(1));
    await pick('Action', actionName('SELECT'));
    await pick('Find the element by', 'Text on it');
    fireEvent.change(screen.getByLabelText('Text on it'), { target: { value: 'City' } });
    fireEvent.change(screen.getByLabelText('Option'), { target: { value: 'Lucknow' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(2));
    await pick('Action', actionName('TYPE'));
    fireEvent.change(screen.getByLabelText('Text on it'), { target: { value: 'Search' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'clay' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(3));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Run steps' })));
    expect(runSteps).toHaveBeenCalledWith([
      { action: 'CLICK', target: { test_id: 'book-now' } },
      { action: 'SELECT', target: { text: 'City' }, value: 'Lucknow' },
      { action: 'TYPE', target: { text: 'Search' }, value: 'clay' },
    ]);
  });

  it('keeps the list while another panel is looked at, and takes steps out of it', async () => {
    start('steps');
    for (const name of ['One', 'Two']) {
      fireEvent.change(screen.getByLabelText('Its name'), { target: { value: name } });
      add();
      await waitFor(() => expect(screen.getByLabelText('Its name')).toHaveValue(''));
    }
    fireEvent.click(screen.getByTestId('simulator-panel-snapshot'));
    fireEvent.click(screen.getByTestId('simulator-panel-steps'));
    await waitFor(() => expect(listed()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: `Remove 1. ${actionName('CLICK')}` }));
    expect(listed().map((item) => item.textContent)).toEqual([`1. ${actionName('CLICK')}button · Two`]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(listed()).toHaveLength(0);
  });

  it('shows no results when the run itself was refused', async () => {
    start('steps', { runSteps: vi.fn().mockResolvedValue(null) });
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'Book' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(1));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Run steps' })));
    expect(screen.queryByTitle('OK')).not.toBeInTheDocument();
  });

  it('waits while steps are running', async () => {
    start('steps', { running: true });
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'Book' } });
    add();
    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(screen.getByRole('button', { name: `Remove 1. ${actionName('CLICK')}` })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('stops at the most one run takes', async () => {
    start('steps');
    await pick('Action', actionName('BACK'));
    for (let count = 1; count <= 40; count += 1) {
      add();
      await waitFor(() => expect(listed()).toHaveLength(count));
    }
    expect(screen.getByText('That is all the steps one run takes (40).')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add step' })).not.toBeInTheDocument();
  });
});

describe('a step as the server takes it', () => {
  const schema = stepSchema({ roleRequired: 'role', targetRequired: 'target', valueRequired: 'value', tooLong: 'long' });
  const issues = (over: Record<string, unknown>) => schema.safeParse({ ...BLANK_STEP, ...over }).error?.issues.map(({ path, message }) => `${path.join('.')}:${message}`) ?? [];

  it('puts an address and a key in fields of their own', () => {
    expect(toStep({ ...BLANK_STEP, action: 'NAVIGATE', value: ' /pods ' })).toEqual({ action: 'NAVIGATE', url: '/pods' });
    expect(toStep({ ...BLANK_STEP, action: 'PRESS', value: 'Enter' })).toEqual({ action: 'PRESS', key: 'Enter' });
    expect(toStep({ ...BLANK_STEP, action: 'ASSERT_URL', value: '/pods' })).toEqual({ action: 'ASSERT_URL', value: '/pods' });
  });

  it('carries nothing a step does not mean', () => {
    expect(toStep({ ...BLANK_STEP, action: 'ROTATE', value: 'left over', target: 'left over' })).toEqual({ action: 'ROTATE' });
  });

  it('never offers a step this form cannot complete', () => {
    expect(STEP_CHOICES).not.toContain('UPLOAD');
    expect(STEP_CHOICES).not.toContain('SWITCH_TAB');
  });

  it('asks only for what is needed', () => {
    expect(issues({ action: 'BACK' })).toEqual([]);
    expect(issues({ action: 'NAVIGATE', value: '  ' })).toEqual(['value:value']);
    expect(issues({ by: 'TEXT', role: '', target: '' })).toEqual(['target:target']);
    expect(issues({ target: 'Book', value: 'a'.repeat(2_001) })).toEqual(['value:long']);
  });

  it('is told in one line', () => {
    expect(stepDetail({ action: 'SWIPE', direction: 'UP' })).toBe('UP');
    expect(stepDetail({ action: 'NAVIGATE', url: '/pods' })).toBe('/pods');
    expect(stepDetail({ action: 'BACK' })).toBe('');
  });
});
