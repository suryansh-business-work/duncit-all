import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { ALL, allow, choose, offerChoices, refusal, resetStudio, scenarioDetail, sessionChoice, studio } from '../mocks/simulator-studio.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import ScenarioEditorPage from '../../src/pages/app-web-simulator/scenarios/editor';

function Where() {
  const { pathname } = useLocation();
  return <p data-testid="where">{pathname}</p>;
}

const open = (id: string, search = '') =>
  renderWithProviders(<p />, {
    initialEntries: [`/app-web-simulator/scenarios/${id}${search}`],
    routes: <Route path="/app-web-simulator/scenarios/:id" element={<><ScenarioEditorPage /><Where /></>} />,
  });

const body = () => document.body;
const field = (label: string) => screen.getByLabelText(label, { exact: false });
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const save = () => press('Save');
const steps = () => screen.queryAllByTestId(/^scenario-step-/).map((row) => row.querySelector('.MuiListItemText-primary')?.textContent);

const openSaved = async (over = {}) => {
  ops.q.TechSimulatorScenario = { data: { simulatorScenario: scenarioDetail(over) } };
  open('sc1');
  await screen.findByRole('heading', { level: 1, name: 'Book a pod' });
};

/** Opens the empty step form and answers its dialog. */
const newStep = async () => {
  press('Add a step');
  return screen.findByRole('dialog', { name: 'Add a step' });
};
/** A dialog hides the page behind it, and gives it back a moment after it has left the screen itself. */
const pageIsBack = () => screen.findByRole('button', { name: 'Save' });
const addIt = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Add a step' }));
const put = (dialog: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label, { exact: false }), { target: { value } });

const sentInput = (operation: string) => mutation(operation).mock.calls[0][0].variables.input;

beforeEach(() => {
  resetStudio();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  offerChoices();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a saved scenario', () => {
  it('is sent back as it was read, without the type names Apollo adds', async () => {
    await openSaved();
    expect(screen.getByText('Version 3, owned by Asha Rao')).toBeInTheDocument();
    expect(steps()).toEqual(['1. Go to an address', '2. Press']);
    save();
    await waitFor(() => expect(mutation('TechSimulatorUpdateScenario')).toHaveBeenCalled());
    const { id, input } = mutation('TechSimulatorUpdateScenario').mock.calls[0][0].variables;
    expect(id).toBe('sc1');
    expect(JSON.stringify(input)).not.toContain('__typename');
    expect(input).toEqual({
      name: 'Book a pod',
      description: 'Finds a pod and books it.',
      status: 'ACTIVE',
      environment: 'STAGING',
      application_key: 'mweb',
      role_label: 'Member',
      device_id: 'dev1',
      account_id: 'acc1',
      preconditions: '',
      expected_result: 'A booking',
      narration: '',
      steps: [
        { action: 'NAVIGATE', url: '/pods', chapter: 'Start' },
        { action: 'CLICK', target: { role: 'button', name: 'Book now', exact: true, nth: 1 }, optional: true },
      ],
      variables: [{ key: 'city', value: 'Lucknow', label: 'City' }],
      record: false,
      preset: '1080P',
      aspect: 'DEVICE',
      fps: 30,
      max_seconds: 300,
      retries: 0,
      shared: false,
    });
    expect(ops.notifySuccess).toHaveBeenCalledWith('The scenario was saved.');
    await waitFor(() => expect(studio.refetch).toHaveBeenCalled());
  });

  it('shows why saving was refused and keeps what was typed', async () => {
    ops.mut.TechSimulatorUpdateScenario = vi.fn().mockRejectedValue(refusal('Pick a name that is not taken.', 'BAD_USER_INPUT'));
    await openSaved();
    type('Description', 'Something new');
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Pick a name that is not taken.'));
    expect(field('Description')).toHaveValue('Something new');
    expect(studio.refetch).not.toHaveBeenCalled();
  });

  it('is a draft again when it was archived, and runs with nothing chosen when it names nothing', async () => {
    await openSaved({ status: 'ARCHIVED', device_id: '', account_id: '' });
    save();
    await waitFor(() => expect(mutation('TechSimulatorUpdateScenario')).toHaveBeenCalled());
    expect(sentInput('TechSimulatorUpdateScenario')).toMatchObject({ status: 'DRAFT', device_id: '', account_id: '' });
  });

  it('cannot be saved by somebody else, who may still check it', async () => {
    await openSaved({ owner_id: 'other' });
    expect(screen.getByText(/belongs to somebody else/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
  });

  it('can be saved by an administrator', async () => {
    allow(ALL, { is_admin: true });
    await openSaved({ owner_id: 'other' });
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('keeps a device, account and shape that are no longer offered', async () => {
    await openSaved({ device_id: 'gone-device', account_id: 'gone-account', record: true, aspect: 'CUSTOM' });
    expect(screen.getByRole('combobox', { name: 'Device' })).toHaveTextContent('gone-device');
    expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent('gone-account');
    expect(screen.getByRole('combobox', { name: 'Shape' })).toHaveTextContent('CUSTOM');
  });

  it('waits, and says when it cannot be read', async () => {
    ops.q.TechSimulatorScenario = { loading: true };
    open('sc1');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('says when it cannot be read', async () => {
    ops.q.TechSimulatorScenario = { error: refusal('That scenario no longer exists.', 'NOT_FOUND') };
    open('sc1');
    expect(await screen.findByText('That scenario no longer exists.')).toBeInTheDocument();
  });

  it('says when the choices cannot be read', async () => {
    ops.q.TechSimulatorScenarioChoices = { error: refusal('The simulator is stopped.') };
    await openSaved();
    expect(screen.getByText('The simulator is stopped.')).toBeInTheDocument();
  });
});

describe('a new scenario', () => {
  it('says everything that is missing before it is sent', async () => {
    open('new');
    type('Longest run', '5');
    type('Tries again', '9');
    press('Add a value');
    save();
    expect(await screen.findByText('Use at least 3 characters.')).toBeInTheDocument();
    expect(screen.getByText('Choose an application.')).toBeInTheDocument();
    expect(screen.getByText('Add at least one step.')).toBeInTheDocument();
    expect(screen.getByText('Use a number from 10 to 900.')).toBeInTheDocument();
    expect(screen.getByText('Use a number from 0 to 3.')).toBeInTheDocument();
    expect(screen.getByText('Give it a name.')).toBeInTheDocument();
    expect(mutation('TechSimulatorCreateScenario')).not.toHaveBeenCalled();
  });

  it('is created, and opens under its own address', async () => {
    ops.mut.TechSimulatorCreateScenario = vi.fn().mockResolvedValue({ data: { createSimulatorScenario: { id: 'sc9', version: 1 } } });
    open('new');
    type('Name', 'Find a club');
    await choose(body(), /Application/, 'Duncit mWeb');
    fireEvent.click(screen.getByLabelText('Record the screen'));
    await choose(body(), 'Resolution', '4K');
    press('Add a value');
    const value = screen.getByRole('group', { name: 'Value 1' });
    put(value, 'Name in the steps', 'club');
    put(value, 'Usual value', 'Yoga');
    const dialog = await newStep();
    put(dialog, 'What to look for', 'link');
    put(dialog, 'Name', 'Clubs');
    addIt(dialog);
    await waitFor(() => expect(steps()).toEqual(['1. Press']));
    await pageIsBack();
    // Adding a step changes the form; it does not send it.
    expect(mutation('TechSimulatorCreateScenario')).not.toHaveBeenCalled();
    save();
    await waitFor(() => expect(mutation('TechSimulatorCreateScenario')).toHaveBeenCalled());
    expect(sentInput('TechSimulatorCreateScenario')).toMatchObject({
      name: 'Find a club',
      application_key: 'mweb',
      environment: 'STAGING',
      device_id: '',
      account_id: '',
      record: true,
      preset: '2160P',
      variables: [{ key: 'club', value: 'Yoga', label: '' }],
      steps: [{ action: 'CLICK', target: { role: 'link', name: 'Clubs' } }],
    });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/scenarios/sc9'));
  });

  it('stays when creating was refused', async () => {
    ops.mut.TechSimulatorCreateScenario = vi.fn().mockRejectedValue(refusal('Not now.'));
    ops.q.TechSimulatorScenarioDraft = { data: { simulatorScenarioDraft: { steps: [{ action: 'BACK', target: null, value: null }], variables: [], skipped: 0 } } };
    ops.q.TechSimulatorDraftSession = { data: { simulatorSession: sessionChoice() } };
    open('new', '?session=ses1');
    await screen.findByDisplayValue('Duncit mWeb', { exact: false });
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Not now.'));
    expect(screen.getByTestId('where')).toHaveTextContent('/scenarios/new');
  });

  it('starts from what was done in a session, and says what could not become a step', async () => {
    ops.q.TechSimulatorScenarioDraft = {
      data: {
        simulatorScenarioDraft: {
          steps: [{ __typename: 'SimulatorScenarioStep', action: 'FILL', target: { __typename: 'SimulatorTarget', role: null, placeholder: 'Search' }, value: '{{input_1}}' }],
          variables: [{ __typename: 'SimulatorVariable', key: 'input_1', value: '', label: 'Search' }],
          skipped: 3,
        },
      },
    };
    ops.q.TechSimulatorDraftSession = { data: { simulatorSession: sessionChoice({ device_id: 'dev2' }) } };
    open('new', '?session=ses1');
    expect(await screen.findByText('Actions that could not become a step: 3.')).toBeInTheDocument();
    expect(steps()).toEqual(['1. Fill in a field']);
    expect(screen.getByText('Search · {{input_1}}')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Device' })).toHaveTextContent('iPhone 17');
    save();
    await waitFor(() => expect(mutation('TechSimulatorCreateScenario')).toHaveBeenCalled());
    expect(sentInput('TechSimulatorCreateScenario')).toMatchObject({
      application_key: 'mweb',
      steps: [{ action: 'FILL', target: { placeholder: 'Search' }, value: '{{input_1}}' }],
      variables: [{ key: 'input_1', value: '', label: 'Search' }],
    });
  });

  it('waits for the session before it shows a form', async () => {
    ops.q.TechSimulatorScenarioDraft = { loading: true };
    open('new', '?session=ses1');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('says when the session cannot be read', async () => {
    ops.q.TechSimulatorDraftSession = { error: refusal('That session no longer exists.', 'NOT_FOUND') };
    open('new', '?session=gone');
    expect(await screen.findByText('That session no longer exists.')).toBeInTheDocument();
  });

  it('forgets the application and the account when the environment changes, and the account when the application does', async () => {
    await openSaved();
    await choose(body(), 'Environment', 'Production');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Guest, not signed in'));
    await choose(body(), /Application/, 'Duncit CRM');
    await choose(body(), 'Account', 'Demo host');
    expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Demo host');
    save();
    await waitFor(() => expect(sentInput('TechSimulatorUpdateScenario')).toMatchObject({ environment: 'PRODUCTION', application_key: 'crm', account_id: 'acc2' }));
  });

  it('removes a value', async () => {
    await openSaved();
    press('Remove value 1');
    expect(screen.getByText('There are none yet.')).toBeInTheDocument();
    save();
    await waitFor(() => expect(sentInput('TechSimulatorUpdateScenario').variables).toEqual([]));
  });
});

describe('the steps', () => {
  it('move up and down, and go', async () => {
    await openSaved();
    expect(screen.getByRole('button', { name: 'Move step 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move step 2 down' })).toBeDisabled();
    press('Move step 1 down');
    expect(steps()).toEqual(['1. Press', '2. Go to an address']);
    press('Move step 2 up');
    expect(steps()).toEqual(['1. Go to an address', '2. Press']);
    expect(screen.getByText('Optional')).toBeInTheDocument();
    press('Remove step 1, Go to an address');
    press('Remove step 1, Press');
    expect(screen.getByText('There are no steps yet.')).toBeInTheDocument();
  });

  it('are changed in place, showing what was saved', async () => {
    await openSaved();
    press('Change step 2, Press');
    const dialog = await screen.findByRole('dialog', { name: 'Change the step' });
    expect(within(dialog).getByLabelText('What to look for', { exact: false })).toHaveValue('button');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Book now');
    expect(within(dialog).getByLabelText('Which match')).toHaveValue(1);
    await choose(dialog, 'Find it by', 'Text on the screen');
    // A name belongs to a role; another way to find an element has none.
    expect(within(dialog).queryByLabelText('Name')).not.toBeInTheDocument();
    put(dialog, 'What to look for', ' Book ');
    put(dialog, 'Which match', '');
    fireEvent.click(within(dialog).getByLabelText('Match the words exactly'));
    put(dialog, 'Note', 'The main button');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change the step' }));
    await waitFor(() => expect(screen.getByText('Book · The main button')).toBeInTheDocument());
    await pageIsBack();
    save();
    await waitFor(() =>
      expect(sentInput('TechSimulatorUpdateScenario').steps[1]).toEqual({ action: 'CLICK', target: { text: 'Book' }, note: 'The main button', optional: true }),
    );
  });

  it('keep the match and the exact words when only a note is written', async () => {
    await openSaved();
    press('Change step 2, Press');
    const dialog = await screen.findByRole('dialog');
    put(dialog, 'Note', 'The main button');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change the step' }));
    await waitFor(() => expect(screen.getByText('button Book now · The main button')).toBeInTheDocument());
    await pageIsBack();
    save();
    await waitFor(() =>
      expect(sentInput('TechSimulatorUpdateScenario').steps[1]).toEqual({
        action: 'CLICK',
        target: { role: 'button', name: 'Book now', exact: true, nth: 1 },
        note: 'The main button',
        optional: true,
      }),
    );
  });

  it('can be left unchanged', async () => {
    await openSaved();
    const dialog = await newStep();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(steps()).toHaveLength(2);
  });

  it('say what they need before they are added', async () => {
    await openSaved({ steps: [] });
    const dialog = await newStep();
    put(dialog, 'Which match', '999');
    put(dialog, 'Give up after', '1');
    addIt(dialog);
    expect(await within(dialog).findByText('Fill this in.')).toBeInTheDocument();
    expect(within(dialog).getByText('Use a number from 0 to 200.')).toBeInTheDocument();
    expect(within(dialog).getByText('Use a number from 100 to 60000.')).toBeInTheDocument();

    await choose(dialog, 'What it does', 'Upload a file');
    put(dialog, 'File id', 'short');
    addIt(dialog);
    expect(await within(dialog).findByText('Paste the 24 character id of a file in Uploads.')).toBeInTheDocument();

    await choose(dialog, 'What it does', 'Wait');
    await choose(dialog, 'Find it by', 'No element');
    put(dialog, 'Give up after', '');
    addIt(dialog);
    expect(await within(dialog).findByText('Choose an element, or an amount.')).toBeInTheDocument();

    await choose(dialog, 'What it does', 'Press');
    addIt(dialog);
    expect(await within(dialog).findByText('Choose how to find the element.')).toBeInTheDocument();

    await choose(dialog, 'What it does', 'Go to an address');
    addIt(dialog);
    expect(await within(dialog).findByText('Fill this in.')).toBeInTheDocument();
    put(dialog, 'Address', '/pods');
    await waitFor(() => expect(within(dialog).queryByText('Fill this in.')).not.toBeInTheDocument());

    await choose(dialog, 'What it does', 'Expect an address');
    addIt(dialog);
    expect(await within(dialog).findByText('Fill this in.')).toBeInTheDocument();
    put(dialog, 'Note', 'x'.repeat(201));
    addIt(dialog);
    expect(await within(dialog).findByText('Use at most 200 characters.')).toBeInTheDocument();
    expect(steps()).toEqual([]);
  });

  it.each<[string, Array<[string, string]>, object]>([
    ['Go to an address', [['Address', ' /pods ']], { action: 'NAVIGATE', url: '/pods' }],
    ['Go back', [], { action: 'BACK' }],
    ['Press a key', [['Key', 'Enter']], { action: 'PRESS', key: 'Enter', target: { role: 'x' } }],
    ['Swipe', [['How far', '0.4']], { action: 'SWIPE', direction: 'UP', distance: 0.4 }],
    ['Scroll', [['Scroll sideways', '-10'], ['Scroll down', '250.5']], { action: 'SCROLL', dx: -10, dy: 250.5, target: { role: 'x' } }],
    ['Wait', [['Wait, in milliseconds', '500']], { action: 'WAIT_FOR', ms: 500, state: 'visible', target: { role: 'x' } }],
    ['Tick or untick', [], { action: 'CHECK', checked: true, target: { role: 'x' } }],
    ['Switch tab', [['Tab', '1']], { action: 'SWITCH_TAB', index: 1 }],
    ['Upload a file', [['File id', 'a'.repeat(24)]], { action: 'UPLOAD', media_id: 'a'.repeat(24), target: { role: 'x' } }],
    ['Expect a text', [['Text', 'Booked']], { action: 'ASSERT_TEXT', value: 'Booked', target: { role: 'x' } }],
    ['Fill in a field', [], { action: 'FILL', value: '', target: { role: 'x' } }],
  ])('%s is sent with what it needs and no more', async (action, values, sent) => {
    await openSaved({ steps: [] });
    const dialog = await newStep();
    put(dialog, 'What to look for', 'x');
    await choose(dialog, 'What it does', action);
    for (const [label, value] of values) {
      fireEvent.change(within(dialog).getByLabelText(new RegExp(`^${label}`)), { target: { value } });
    }
    addIt(dialog);
    await waitFor(() => expect(steps()).toHaveLength(1));
    await pageIsBack();
    save();
    await waitFor(() => expect(sentInput('TechSimulatorUpdateScenario').steps).toEqual([sent]));
  });

  it('press a key or scroll with no element at all', async () => {
    await openSaved({ steps: [] });
    const dialog = await newStep();
    await choose(dialog, 'What it does', 'Press a key');
    await choose(dialog, 'Find it by', 'No element');
    put(dialog, 'Key', 'Escape');
    addIt(dialog);
    await waitFor(() => expect(steps()).toHaveLength(1));
    await pageIsBack();
    const second = await newStep();
    await choose(second, 'What it does', 'Scroll');
    await choose(second, 'Find it by', 'No element');
    put(second, 'Scroll down', '100');
    addIt(second);
    await waitFor(() => expect(steps()).toHaveLength(2));
    await pageIsBack();
    save();
    await waitFor(() =>
      expect(sentInput('TechSimulatorUpdateScenario').steps).toEqual([
        { action: 'PRESS', key: 'Escape' },
        { action: 'SCROLL', dy: 100 },
      ]),
    );
  });

  it('drop a snapshot reference when they are changed, and show it until then', async () => {
    await openSaved({ steps: [{ action: 'CHECK', target: { ref: 'e12' }, checked: false }] });
    expect(screen.getByText('e12')).toBeInTheDocument();
    press('Change step 1, Tick or untick');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: 'Find it by' })).toHaveTextContent('No element');
    expect(within(dialog).getByLabelText('Ticked')).not.toBeChecked();
    await choose(dialog, 'Find it by', 'Test id');
    put(dialog, 'What to look for', 'terms');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change the step' }));
    await waitFor(() => expect(screen.getByText('terms')).toBeInTheDocument());
    await pageIsBack();
    save();
    await waitFor(() => expect(sentInput('TechSimulatorUpdateScenario').steps).toEqual([{ action: 'CHECK', target: { test_id: 'terms' }, checked: false }]));
  });

  it('show the direction, the state and the amounts that were saved', async () => {
    await openSaved({ steps: [{ action: 'SWIPE', direction: 'LEFT', distance: 0.5, target: null }] });
    press('Change step 1, Swipe');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: 'Direction' })).toHaveTextContent('Left');
    expect(within(dialog).getByLabelText('How far')).toHaveValue(0.5);
  });
});

describe('checking', () => {
  it('names what stops it and what is worth a look, by step', async () => {
    studio.answers.TechSimulatorCheckScenario = () => ({
      validateSimulatorScenario: {
        ok: false,
        issues: [
          { step: 1, level: 'ERROR', code: 'UNKNOWN_VARIABLE' },
          { step: -1, level: 'ERROR', code: 'APPLICATION_DISABLED' },
          { step: 0, level: 'WARNING', code: 'CSS_SELECTOR' },
          { step: -1, level: 'WARNING', code: 'A_NEW_CODE' },
        ],
      },
    });
    await openSaved();
    press('Check');
    expect(await screen.findByText('Fix these before running it')).toBeInTheDocument();
    const lists = screen.getAllByRole('alert').map((alert) => alert.textContent);
    // The whole scenario comes before its steps.
    expect(lists[0]).toMatch(/The scenario.*switched off.*Step 2.*not in the list/);
    expect(lists[1]).toMatch(/Worth a look.*A_NEW_CODE.*Step 1.*CSS selector/);
    expect(studio.client.query.mock.calls[0][0].variables.input.name).toBe('Book a pod');
    expect(mutation('TechSimulatorUpdateScenario')).not.toHaveBeenCalled();
  });

  it('says when nothing stops it', async () => {
    studio.answers.TechSimulatorCheckScenario = () => ({ validateSimulatorScenario: { ok: true, issues: [] } });
    await openSaved();
    press('Check');
    expect(await screen.findByText('Nothing stops this scenario from running.')).toBeInTheDocument();
    expect(screen.queryByText('Worth a look')).not.toBeInTheDocument();
  });

  it('clears the last answer when checking itself failed', async () => {
    studio.answers.TechSimulatorCheckScenario = () => ({ validateSimulatorScenario: { ok: true, issues: [] } });
    await openSaved();
    press('Check');
    await screen.findByText('Nothing stops this scenario from running.');
    studio.client.query.mockRejectedValueOnce(refusal('The server did not answer.'));
    press('Check');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The server did not answer.'));
    expect(screen.queryByText('Nothing stops this scenario from running.')).not.toBeInTheDocument();
  });
});

describe('versions', () => {
  beforeEach(() => {
    ops.q.TechSimulatorScenarioVersions = {
      data: { simulatorScenarioVersions: [{ version: 2, steps: 4, saved_by_name: 'Ravi', created_at: '2026-11-19T10:30:00.000Z' }] },
    };
  });

  it('restores an earlier one after a yes, and reads the scenario again', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await openSaved();
    press('Versions');
    expect(await screen.findByText('Version 2, steps: 4')).toBeInTheDocument();
    expect(screen.getByText(`Ravi, ${formatDateTime('2026-11-19T10:30:00.000Z')}`)).toBeInTheDocument();
    press('Restore');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('TechSimulatorRestoreScenario')).not.toHaveBeenCalled();
    // The button takes no second press until the first one has been answered.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restore' })).toBeEnabled());
    press('Restore');
    await waitFor(() => expect(mutation('TechSimulatorRestoreScenario')).toHaveBeenCalledWith({ variables: { id: 'sc1', version: 2 } }));
    await waitFor(() => expect(studio.refetch).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Version 2, steps: 4')).not.toBeInTheDocument());
  });

  it('stays open when restoring was refused', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorRestoreScenario = vi.fn().mockRejectedValue(refusal('That version no longer exists.'));
    await openSaved();
    press('Versions');
    await screen.findByText('Version 2, steps: 4');
    press('Restore');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That version no longer exists.'));
    expect(screen.getByText('Version 2, steps: 4')).toBeInTheDocument();
    press('Close');
    await waitFor(() => expect(screen.queryByText('Version 2, steps: 4')).not.toBeInTheDocument());
  });

  it('can be read, not restored, by somebody else', async () => {
    await openSaved({ owner_id: 'other' });
    press('Versions');
    expect(await screen.findByText('Version 2, steps: 4')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
  });

  it('says when there are none, and waits while they are read', async () => {
    ops.q.TechSimulatorScenarioVersions = { data: { simulatorScenarioVersions: [] } };
    await openSaved();
    press('Versions');
    expect(await screen.findByText('There are no earlier versions.')).toBeInTheDocument();
  });

  it('waits while they are read', async () => {
    ops.q.TechSimulatorScenarioVersions = { loading: true };
    await openSaved();
    press('Versions');
    await screen.findByRole('heading', { name: 'Versions' });
    expect(screen.queryByText('There are no earlier versions.')).not.toBeInTheDocument();
  });
});
