import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { ALL, allow, choose, offerChoices, refusal, resetStudio, runDetail, scenarioRow, sessionChoice, studio, table, timesAsked } from '../mocks/simulator-studio.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import ScenariosPage from '../../src/pages/app-web-simulator/scenarios';
import { buildScenarioColumns } from '../../src/pages/app-web-simulator/scenarios/scenarioColumns';

const LIST = 'TechSimulatorScenariosTable';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

const open = (search = '') =>
  renderWithProviders(<p />, {
    initialEntries: [`/list${search}`],
    routes: [
      <Route key="list" path="/list" element={<><ScenariosPage /><Where /></>} />,
      <Route key="rest" path="*" element={<Where />} />,
    ],
  });

const rowOf = (id: string) => screen.findByTestId(`tech-simulator-scenarios-row-${id}`);

const pick = async (id: string, item: string) => {
  fireEvent.click(within(await rowOf(id)).getByTestId('row-actions-menu'));
  fireEvent.click(await screen.findByTestId(`row-actions-menu-${item}`));
};

const where = () => screen.getByTestId('where').textContent;

beforeEach(() => {
  resetStudio();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  offerChoices();
  table(LIST, 'simulatorScenariosTable', [scenarioRow()]);
  table('TechSimulatorExecutionsTable', 'simulatorExecutionsTable', [runDetail()]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the scenario list', () => {
  it('says what each scenario is and how its runs went, newest change first', async () => {
    table(LIST, 'simulatorScenariosTable', [
      scenarioRow(),
      scenarioRow({ id: 'sc2', name: 'Never run', role_label: '', record: false, last_run_status: '', last_run_at: null, runs: 0, passes: 0, environment: 'PRODUCTION' }),
    ]);
    open();
    const first = within(await rowOf('sc1'));
    expect(first.getByText('Book a pod')).toBeInTheDocument();
    expect(first.getByText('Staging')).toBeInTheDocument();
    expect(first.getByText('Active')).toBeInTheDocument();
    expect(first.getByText('4 of 5')).toBeInTheDocument();
    expect(first.getByText('Passed')).toBeInTheDocument();
    expect(first.getByText('Yes')).toBeInTheDocument();
    expect(first.getByText(formatDateTime('2026-11-21T10:30:00.000Z'))).toBeInTheDocument();
    const second = within(await rowOf('sc2'));
    expect(second.getByText('Production')).toBeInTheDocument();
    expect(second.getByText('0 of 0')).toBeInTheDocument();
    expect(second.getByText('No')).toBeInTheDocument();
    // No role and no run are dashes, not blanks.
    expect(second.getAllByText('—').length).toBeGreaterThanOrEqual(2);
    expect(studio.client.query.mock.calls[0][0].variables.query).toMatchObject({ sort_by: 'updated_at', sort_dir: 'desc' });
  });

  it('offers the time of the last run as a column that is hidden at first', () => {
    const noop = vi.fn();
    const columns = buildScenarioColumns((key) => key, { onOpen: noop, onRun: noop, onDuplicate: noop, onArchive: noop }, true);
    const column = columns.find(({ field }) => field === 'last_run_at');
    expect(column?.hide).toBe(true);
    expect(column?.valueGetter?.(scenarioRow())).toBe(formatDateTime('2026-11-20T10:30:00.000Z'));
    expect(column?.valueGetter?.(scenarioRow({ last_run_at: null }))).toBe('—');
  });

  it('opens a scenario from its row', async () => {
    open();
    fireEvent.click(within(await rowOf('sc1')).getByText('Book a pod'));
    await waitFor(() => expect(where()).toBe('/app-web-simulator/scenarios/sc1'));
  });

  it('opens a scenario from its menu', async () => {
    open();
    await pick('sc1', 'open');
    await waitFor(() => expect(where()).toBe('/app-web-simulator/scenarios/sc1'));
  });

  it('is read only for somebody who may not automate', async () => {
    allow(['simulator.view']);
    open('?session=ses1');
    const row = within(await rowOf('sc1'));
    expect(row.queryByTestId('row-actions-menu')).not.toBeInTheDocument();
    expect(screen.queryByText('New scenario')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(row.getByText('Book a pod'));
    expect(where()).toContain('/list');
  });

  it('copies a scenario and reads the list again', async () => {
    open();
    await rowOf('sc1');
    const before = timesAsked(LIST);
    await pick('sc1', 'duplicate');
    await waitFor(() => expect(mutation('TechSimulatorDuplicateScenario')).toHaveBeenCalledWith({ variables: { id: 'sc1' } }));
    expect(ops.notifySuccess).toHaveBeenCalledWith('A copy was made.');
    await waitFor(() => expect(timesAsked(LIST)).toBeGreaterThan(before));
  });

  it('says why a copy was refused, and leaves the list alone', async () => {
    ops.mut.TechSimulatorDuplicateScenario = vi.fn().mockRejectedValue(refusal('That scenario no longer exists.', 'NOT_FOUND'));
    open();
    await rowOf('sc1');
    const before = timesAsked(LIST);
    await pick('sc1', 'duplicate');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That scenario no longer exists.'));
    expect(timesAsked(LIST)).toBe(before);
  });

  it('archives only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    open();
    await pick('sc1', 'archive');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0].message).toContain('Book a pod');
    expect(mutation('TechSimulatorArchiveScenario')).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('row-actions-menu-archive')).not.toBeInTheDocument());
    await pick('sc1', 'archive');
    await waitFor(() => expect(mutation('TechSimulatorArchiveScenario')).toHaveBeenCalledWith({ variables: { id: 'sc1', archived: true } }));
    expect(ops.notifySuccess).toHaveBeenCalledWith('The scenario was archived.');
  });

  it('takes one out of the archive without asking, and cannot run it before', async () => {
    table(LIST, 'simulatorScenariosTable', [scenarioRow({ status: 'ARCHIVED' })]);
    open();
    fireEvent.click(within(await rowOf('sc1')).getByTestId('row-actions-menu'));
    expect(await screen.findByTestId('row-actions-menu-run')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('row-actions-menu-archive'));
    await waitFor(() => expect(mutation('TechSimulatorArchiveScenario')).toHaveBeenCalledWith({ variables: { id: 'sc1', archived: false } }));
    expect(ops.confirm).not.toHaveBeenCalled();
  });

  it('says why archiving was refused', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorArchiveScenario = vi.fn().mockRejectedValue(refusal('That scenario no longer exists.'));
    open();
    await pick('sc1', 'archive');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That scenario no longer exists.'));
  });
});

describe('running a scenario', () => {
  const openRun = async () => {
    open();
    await pick('sc1', 'run');
    return screen.findByRole('dialog', { name: 'Run Book a pod' });
  };
  const start = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Start the run' }));

  it('runs with what the scenario says, and shows how it goes', async () => {
    ops.mut.TechSimulatorExecuteScenario = vi.fn().mockResolvedValue({ data: { executeSimulatorScenario: { id: 'run1' } } });
    ops.q.TechSimulatorExecution = { data: { simulatorExecution: runDetail() } };
    const dialog = await openRun();
    expect(within(dialog).getByText('The device of the scenario')).toBeInTheDocument();
    expect(within(dialog).getByText('The account of the scenario')).toBeInTheDocument();
    // A value with no label is known by its name.
    fireEvent.change(within(dialog).getByLabelText('query'), { target: { value: 'yoga' } });
    start(dialog);
    await waitFor(() =>
      expect(mutation('TechSimulatorExecuteScenario')).toHaveBeenCalledWith({
        variables: {
          input: {
            scenario_id: 'sc1',
            device_id: null,
            account_id: null,
            record: true,
            confirm_production: false,
            variables: [
              { key: 'city', value: 'Lucknow' },
              { key: 'query', value: 'yoga' },
            ],
          },
        },
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Run' })).toBeInTheDocument();
    expect(where()).toContain('run=run1');
    expect(studio.startPolling).toHaveBeenCalledWith(3000);
  });

  it('asks for a device when the scenario names none', async () => {
    table(LIST, 'simulatorScenariosTable', [scenarioRow({ device_id: '', account_id: '', variables: [] })]);
    const dialog = await openRun();
    expect(within(dialog).getByText('Guest, not signed in')).toBeInTheDocument();
    expect(within(dialog).queryByText('Values for this run')).not.toBeInTheDocument();
    start(dialog);
    expect(await within(dialog).findByText('Choose a device to run on.')).toBeInTheDocument();
    await choose(dialog, 'Device', 'iPhone 17');
    await choose(dialog, 'Account', 'Demo member (Member)');
    start(dialog);
    await waitFor(() =>
      expect(mutation('TechSimulatorExecuteScenario').mock.calls[0][0].variables.input).toMatchObject({ device_id: 'dev2', account_id: 'acc1' }),
    );
  });

  it('runs on production only for somebody who says so', async () => {
    table(LIST, 'simulatorScenariosTable', [scenarioRow({ environment: 'PRODUCTION' })]);
    const dialog = await openRun();
    start(dialog);
    expect(await within(dialog).findByText('Confirm that this may run on production.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByLabelText('I understand this runs on production'));
    start(dialog);
    await waitFor(() => expect(mutation('TechSimulatorExecuteScenario').mock.calls[0][0].variables.input.confirm_production).toBe(true));
  });

  it('shows the refusal and keeps what was filled in', async () => {
    ops.mut.TechSimulatorExecuteScenario = vi.fn().mockRejectedValue(refusal('Fix the scenario first.', 'BAD_USER_INPUT'));
    const dialog = await openRun();
    fireEvent.change(within(dialog).getByLabelText('City'), { target: { value: 'Delhi' } });
    start(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Fix the scenario first.'));
    expect(within(dialog).getByLabelText('City')).toHaveValue('Delhi');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('waits for the choices', async () => {
    ops.q.TechSimulatorScenarioChoices = { loading: true };
    const dialog = await openRun();
    expect(within(dialog).queryByRole('button', { name: 'Start the run' })).not.toBeInTheDocument();
  });

  it('says when the choices cannot be read', async () => {
    ops.q.TechSimulatorScenarioChoices = { error: refusal('The simulator is stopped.') };
    const dialog = await openRun();
    expect(within(dialog).getByText('The simulator is stopped.')).toBeInTheDocument();
  });

  it('does not ask for accounts when they may not be seen', async () => {
    allow(ALL.filter((permission) => permission !== 'simulator.credentials.view_metadata'));
    const dialog = await openRun();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Account' }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(1);
    expect(studio.asked).not.toHaveBeenCalledWith('TechSimulatorScenarioAccounts', expect.anything());
  });
});

describe('the runs', () => {
  const openRuns = async () => {
    open('?selectedtab=runs');
    return screen.findByTestId('tech-simulator-executions-row-run1');
  };

  it('lists every run, and opens one', async () => {
    ops.q.TechSimulatorExecution = { data: { simulatorExecution: runDetail() } };
    table('TechSimulatorExecutionsTable', 'simulatorExecutionsTable', [
      runDetail(),
      runDetail({ id: 'run2', status: 'FAILED', error_code: 'TIMEOUT', finished_at: '2026-11-20T10:40:00.000Z', started_by: 'AI' }),
    ]);
    const row = within(await openRuns());
    expect(row.getByText('2 of 4')).toBeInTheDocument();
    expect(row.getByText('Person')).toBeInTheDocument();
    const failed = within(await screen.findByTestId('tech-simulator-executions-row-run2'));
    expect(failed.getByText('TIMEOUT')).toBeInTheDocument();
    expect(failed.getByText('AI')).toBeInTheDocument();
    expect(failed.getByText(formatDateTime('2026-11-20T10:40:00.000Z'))).toBeInTheDocument();
    fireEvent.click(row.getByText('Book a pod'));
    expect(await screen.findByRole('heading', { name: 'Run' })).toBeInTheDocument();
    expect(where()).toContain('run=run1');
  });

  it('follows a running one step by step and can stop it', async () => {
    ops.q.TechSimulatorExecution = { data: { simulatorExecution: runDetail() } };
    open('?run=run1');
    expect(await screen.findByRole('progressbar', { name: 'Progress of the run' })).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('1. Go to an address')).toBeInTheDocument();
    expect(screen.getByText('TIMEOUT · No answer in time')).toBeInTheDocument();
    expect(screen.getByText('0:10.0, tries: 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the recording' })).toHaveAttribute('href', '/app-web-simulator/recordings?recording=rec1');
    expect(screen.getByRole('link', { name: 'Open the session' })).toHaveAttribute('href', '/app-web-simulator/launch/ses1');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel the run' }));
    await waitFor(() => expect(mutation('TechSimulatorCancelExecution')).toHaveBeenCalledWith({ variables: { id: 'run1' } }));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(where()).not.toContain('run='));
  });

  it('does not read it again when stopping was refused', async () => {
    ops.q.TechSimulatorExecution = { data: { simulatorExecution: runDetail() } };
    ops.mut.TechSimulatorCancelExecution = vi.fn().mockRejectedValue(refusal('That run is not running.'));
    open('?run=run1');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel the run' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That run is not running.'));
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('shows why a finished one failed, and stops asking', async () => {
    ops.q.TechSimulatorExecution = {
      data: {
        simulatorExecution: runDetail({
          status: 'FAILED',
          recording_id: '',
          steps: [],
          total_steps: 0,
          done_steps: 0,
          error_code: 'SESSION_ERROR',
          error_message: 'The browser closed',
          finished_at: '2026-11-20T10:40:00.000Z',
        }),
      },
    };
    open('?run=run1');
    expect(await screen.findByText('SESSION_ERROR: The browser closed')).toBeInTheDocument();
    expect(screen.getByText('No step has finished yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel the run' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open the recording' })).not.toBeInTheDocument();
    expect(studio.startPolling).not.toHaveBeenCalled();
  });

  it('waits for a run that is being read', async () => {
    ops.q.TechSimulatorExecution = { loading: true };
    open('?run=run1');
    expect(await screen.findByRole('heading', { name: 'Run' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Progress of the run' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('says when a run cannot be read', async () => {
    ops.q.TechSimulatorExecution = { error: refusal('That run no longer exists.') };
    open('?run=gone');
    expect(await screen.findByText('That run no longer exists.')).toBeInTheDocument();
  });
});

describe('starting from a session', () => {
  const draft = { steps: [{ action: 'CLICK', target: { role: 'button', name: 'Book' } }], variables: [], skipped: 2 };

  beforeEach(() => {
    ops.q.TechSimulatorDraftSessions = { data: { simulatorSessionsTable: { rows: [sessionChoice()] } } };
    ops.q.TechSimulatorScenarioDraft = { data: { simulatorScenarioDraft: draft } };
  });

  it('opens for the session in the address, says what it gives, and starts the editor with it', async () => {
    open('?session=ses1');
    const dialog = await screen.findByRole('dialog', { name: 'Start a scenario from a session' });
    expect(within(dialog).getByText('Steps: 1. Values to fill in: 0. Left out because they could not become a step: 2.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use these steps' }));
    await waitFor(() => expect(where()).toBe('/app-web-simulator/scenarios/new?session=ses1'));
  });

  it('keeps the session in the list when it is older than the newest ones', async () => {
    open('?session=old');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: 'Session' })).toHaveTextContent('old');
  });

  it('asks for a session before it goes on, and warns when there is nothing in it', async () => {
    ops.q.TechSimulatorScenarioDraft = { data: { simulatorScenarioDraft: { ...draft, steps: [] } } };
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'From a session' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use these steps' }));
    expect(await within(dialog).findByText('Choose a session.')).toBeInTheDocument();
    await choose(dialog, 'Session', `Duncit mWeb, Pixel 9, ${formatDateTime('2026-11-20T10:30:00.000Z')}`);
    expect(await within(dialog).findByText(/Steps: 0\./)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('waits for the sessions', async () => {
    ops.q.TechSimulatorDraftSessions = { loading: true };
    open('?session=ses1');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('combobox', { name: 'Session' })).not.toBeInTheDocument();
  });

  it('says when the sessions cannot be read', async () => {
    ops.q.TechSimulatorDraftSessions = { error: refusal('You may not do that.', 'FORBIDDEN') };
    open('?session=ses1');
    expect(await screen.findByText('You may not do that.')).toBeInTheDocument();
  });
});
