import { act, fireEvent, screen, within } from '@testing-library/react-native';

import * as docs from '@/graphql/callWorkflows';
import { CrmAppLeadSearchDocument } from '@/graphql/leads';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { CallWorkflowEditorScreen } from '../call-workflows/CallWorkflowEditorScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
}));

/** One Dynamic Content workflow on the phone: its fields, its steps as cards, Save, Preview and Delete. */

const request = gqlRequest as jest.Mock;
const SAVED = {
  id: 'w1',
  name: 'Venue follow-up',
  description: 'Second call to a venue',
  entry_conditions: 'The owner asks about weekdays',
  is_active: true,
  graph: {
    nodes: [
      { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: null } },
      {
        id: 'data_1',
        type: 'data',
        position: { x: 40, y: 140 },
        data: { source: 'previous_calls' },
      },
      {
        id: 'action_1',
        type: 'action',
        position: { x: 40, y: 280 },
        data: { label: 'Move on', action: 'set_lead_stage', stage: 'Interested' },
      },
      { id: 'end_1', type: 'end', position: { x: 40, y: 420 }, data: {} },
    ],
    edges: [
      { id: 'edge_1', source: 'start', target: 'data_1', data: { condition: null } },
      { id: 'edge_2', source: 'data_1', target: 'action_1', data: { condition: 'they are keen' } },
      { id: 'edge_3', source: 'data_1', target: 'end_1', data: { condition: 'not now' } },
      { id: 'edge_4', source: 'action_1', target: 'gone_1', data: { condition: null } },
    ],
  },
};
const LEAD = {
  entity_type: 'VENUE_LEAD',
  id: 'v1',
  name: 'Cafe Blue',
  city: 'Lucknow',
  lead_status: null,
  phones: [],
};
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppCallWorkflowDocument) return { crmCallWorkflow: SAVED };
    if (doc === docs.CrmAppSaveCallWorkflowDocument) return { saveCrmCallWorkflow: { id: 'w9' } };
    if (doc === docs.CrmAppDeleteCallWorkflowDocument) return { deleteCrmCallWorkflow: true };
    if (doc === CrmAppLeadSearchDocument)
      return { searchCrmLeads: { total: 1, page: 1, page_size: 25, rows: [LEAD] } };
    if (doc === docs.CrmAppCallWorkflowPreviewDocument)
      return {
        crmCallWorkflowPreview: {
          data: [{ source: 'previous_calls', value: '[{"outcome":"callback"}]' }],
          instructions: 'Workflow "Venue follow-up": ask about weekdays first.',
        },
      };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const savedInput = () => callsTo(docs.CrmAppSaveCallWorkflowDocument).at(-1)?.[1].input;
const type = (testID: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(testID), text);
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const save = async () => act(async () => press('workflow-save'));

/** Adds a step of `kind` after `from` through "Add next step". */
const addAfter = (from: string, kind: string) => {
  press(`step-add-next-${from}`);
  press(`add-step-${kind}`);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  serve();
});

describe('CallWorkflowEditorScreen — a new workflow', () => {
  it('starts with the start step, checks its own fields and the drawing before sending anything', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'New Dynamic Content' });
    expect(screen.getByTestId('step-start')).toBeOnTheScreen();
    expect(screen.queryByTestId('step-remove-start')).toBeNull();
    expect(screen.getByText('Save the workflow before previewing it.')).toBeOnTheScreen();
    await save();
    expect(screen.getByTestId('workflow-name-error')).toHaveTextContent('Give the workflow a name');
    expect(screen.getByTestId('workflow-entry-error')).toHaveTextContent(
      'Say when the AI should pick this workflow',
    );
    type('workflow-name', 'Venue intro');
    type('workflow-entry', 'A venue owner picks up');
    await save();
    expect(screen.getByTestId('workflow-error')).toHaveTextContent(/Fix the highlighted steps/);
    expect(
      screen.getByText('A workflow needs a start step and at least one more step'),
    ).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppSaveCallWorkflowDocument)).toHaveLength(0);
  });

  it('adds steps and arrows from the cards, asks for each step’s settings, and saves the drawing', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    type('workflow-name', 'Venue intro');
    type('workflow-entry', 'A venue owner picks up');
    addAfter('start', 'ask');
    expect(screen.getByText('Ask step · ask_1')).toBeOnTheScreen();
    await act(async () => press('step-done'));
    expect(screen.getByTestId('step-text-error')).toHaveTextContent(
      'An ask step needs its question',
    );
    type('step-text', 'Are weekdays free?');
    await act(async () => press('step-done'));
    expect(screen.queryByTestId('step-sheet')).toBeNull();
    expect(
      within(screen.getByTestId('step-ask_1')).getByText('Are weekdays free?'),
    ).toBeOnTheScreen();
    // An end needs no settings, so no sheet opens.
    addAfter('ask_1', 'end');
    expect(screen.queryByTestId('step-sheet')).toBeNull();
    expect(screen.queryByTestId('step-add-next-end_1')).toBeNull();
    // A second way out of the ask step needs a condition on each.
    addAfter('ask_1', 'say');
    type('step-label', 'Pitch');
    type('step-text', 'Tell them about pods');
    await act(async () => press('step-done'));
    await save();
    expect(screen.getByTestId('branch-errors-edge_2')).toHaveTextContent(
      'Step "ask_1" has several arrows: say when to take this one',
    );
    expect(screen.getByTestId('branch-errors-edge_3')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppSaveCallWorkflowDocument)).toHaveLength(0);
    // Name each branch.
    press('branch-edit-edge_2');
    expect(screen.getByText('Arrow Ask (ask_1) → End (end_1)')).toBeOnTheScreen();
    type('branch-condition', '');
    await act(async () => press('branch-done'));
    expect(screen.getByTestId('branch-condition-error')).toHaveTextContent(/several arrows/);
    type('branch-condition', 'not interested');
    await act(async () => press('branch-done'));
    press('branch-edit-edge_3');
    type('branch-condition', 'weekdays free');
    await act(async () => press('branch-done'));
    expect(screen.queryByTestId('branch-errors-edge_2')).toBeNull();
    expect(
      within(screen.getByTestId('branch-edge_3')).getByText('Goes to Pitch · weekdays free'),
    ).toBeOnTheScreen();
    // Pitch then ends: an arrow to a step that is already there.
    press('step-connect-say_1');
    await act(async () => press('branch-done'));
    expect(screen.getByText('Pick the step this arrow leads to')).toBeOnTheScreen();
    press('branch-target-end_1');
    await act(async () => press('branch-done'));
    await save();
    expect(savedInput()).toEqual({
      name: 'Venue intro',
      description: '',
      entry_conditions: 'A venue owner picks up',
      is_active: true,
      graph: {
        nodes: [
          { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} },
          {
            id: 'ask_1',
            type: 'ask',
            position: { x: 0, y: 120 },
            data: { text: 'Are weekdays free?' },
          },
          { id: 'end_1', type: 'end', position: { x: 0, y: 240 }, data: {} },
          {
            id: 'say_1',
            type: 'say',
            position: { x: 0, y: 360 },
            data: { label: 'Pitch', text: 'Tell them about pods' },
          },
        ],
        edges: [
          { id: 'edge_1', source: 'start', target: 'ask_1', data: {} },
          { id: 'edge_2', source: 'ask_1', target: 'end_1', data: { condition: 'not interested' } },
          { id: 'edge_3', source: 'ask_1', target: 'say_1', data: { condition: 'weekdays free' } },
          { id: 'edge_4', source: 'say_1', target: 'end_1', data: {} },
        ],
      },
    });
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('removes a step with its arrows and an arrow on its own, and cancels a sheet without a change', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    addAfter('start', 'end');
    addAfter('start', 'condition');
    press('step-cancel');
    expect(screen.queryByTestId('step-sheet')).toBeNull();
    expect(screen.getByTestId('step-condition_1')).toBeOnTheScreen();
    press('branch-remove-edge_1');
    expect(screen.queryByTestId('branch-edge_1')).toBeNull();
    press('step-remove-condition_1');
    expect(screen.queryByTestId('step-condition_1')).toBeNull();
    expect(screen.queryByTestId('branch-edge_2')).toBeNull();
    press('step-connect-start');
    press('branch-cancel');
    expect(screen.queryByTestId('branch-sheet')).toBeNull();
    press('step-add-next-start');
    press('add-step-sheet-close');
    expect(screen.queryByTestId('add-step-sheet')).toBeNull();
  });

  it('asks a data step for its source and an action step for what each action needs', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    addAfter('start', 'data');
    await act(async () => press('step-done'));
    expect(screen.getByText('A data step needs the source it reads')).toBeOnTheScreen();
    press('step-source-lead_stage');
    await act(async () => press('step-done'));
    expect(within(screen.getByTestId('step-data_1')).getByText('Lead stage')).toBeOnTheScreen();
    addAfter('data_1', 'action');
    await act(async () => press('step-done'));
    expect(screen.getByText('An action step needs the action it runs')).toBeOnTheScreen();
    press('step-action-set_lead_stage');
    expect(screen.queryByTestId('step-note')).toBeNull();
    await act(async () => press('step-done'));
    expect(screen.getByTestId('step-stage-error')).toHaveTextContent(
      'Pick the stage this action moves the lead to',
    );
    press('step-action-schedule_callback');
    expect(screen.queryByTestId('step-stage')).toBeNull();
    type('step-hours', '0');
    await act(async () => press('step-done'));
    expect(screen.getByTestId('step-hours-error')).toHaveTextContent(
      'Enter whole hours from 1 to 2160',
    );
    type('step-hours', '48');
    type('step-note', 'Call back about pods');
    await act(async () => press('step-done'));
    expect(
      within(screen.getByTestId('step-action_1')).getByText('Schedule a callback'),
    ).toBeOnTheScreen();
    press('step-edit-action_1');
    press('step-action-add_note');
    expect(screen.queryByTestId('step-hours')).toBeNull();
    expect(screen.getByTestId('step-note')).toBeOnTheScreen();
    await act(async () => press('step-done'));
    press('step-edit-icon-action_1');
    press('step-action-set_lead_stage');
    type('step-stage', 'Interested');
    await act(async () => press('step-done'));
    expect(
      within(screen.getByTestId('step-action_1')).getByText('Set lead stage · Interested'),
    ).toBeOnTheScreen();
  });

  it('puts the server’s field errors on the field, step and arrow they name, and words any other failure', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    type('workflow-name', 'Venue intro');
    type('workflow-entry', 'A venue owner picks up');
    addAfter('start', 'end');
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppSaveCallWorkflowDocument,
          () =>
            Promise.reject(
              new ApiError('name: The name is taken', 400, {
                code: 'BAD_USER_INPUT',
                fields: [
                  { field: 'name', message: 'The name is taken' },
                  {
                    field: 'graph.nodes.1',
                    message: 'Step "end_1" cannot be reached from the start',
                  },
                  { field: 'graph.edges.0.data.condition', message: 'Too vague' },
                  { field: 'graph', message: 'The drawing is too big' },
                  { field: 'graph.nodes.0.data' },
                ],
              }),
            ),
        ],
      ]),
    );
    await save();
    expect(screen.getByTestId('workflow-name-error')).toHaveTextContent('The name is taken');
    expect(screen.getByTestId('step-errors-end_1')).toHaveTextContent(/cannot be reached/);
    expect(screen.getByTestId('branch-errors-edge_1')).toHaveTextContent('Too vague');
    expect(screen.getByTestId('workflow-graph-error')).toHaveTextContent('The drawing is too big');
    expect(screen.getByTestId('workflow-error')).toHaveTextContent(/The name is taken/);
    expect(mockNav.goBack).not.toHaveBeenCalled();
    // Any change clears what the server said about the old drawing.
    press('branch-remove-edge_1');
    expect(screen.queryByTestId('step-errors-end_1')).toBeNull();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppSaveCallWorkflowDocument, () => Promise.reject(new Error('Network error'))],
      ]),
    );
    press('step-connect-start');
    press('branch-target-end_1');
    await act(async () => press('branch-done'));
    expect(screen.queryByTestId('step-errors-end_1')).toBeNull();
    await save();
    expect(screen.getByTestId('workflow-error')).toHaveTextContent(/Network error/);
  });
});

describe('CallWorkflowEditorScreen — a saved workflow', () => {
  beforeEach(() => {
    mockParams = { id: 'w1' };
  });

  it('shows its fields and steps as saved, and saves it in place with its positions', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    expect(await screen.findByDisplayValue('Venue follow-up')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppCallWorkflowDocument)[0]?.[1]).toEqual({ id: 'w1' });
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Edit Dynamic Content' });
    expect(within(screen.getByTestId('step-data_1')).getByText('Previous calls')).toBeOnTheScreen();
    expect(within(screen.getByTestId('step-action_1')).getByText('Move on')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('step-action_1')).getByText('Set lead stage · Interested'),
    ).toBeOnTheScreen();
    expect(within(screen.getByTestId('step-start')).getByText('Start (start)')).toBeOnTheScreen();
    // An arrow to a step that is gone (stale data) still shows, by its id.
    expect(
      within(screen.getByTestId('branch-edge_4')).getByText('Goes to gone_1'),
    ).toBeOnTheScreen();
    press('branch-edit-edge_4');
    expect(screen.getByText('Arrow Move on → gone_1')).toBeOnTheScreen();
    press('branch-cancel');
    press('branch-remove-edge_4');
    press('workflow-active');
    await save();
    expect(savedInput()).toMatchObject({
      id: 'w1',
      name: 'Venue follow-up',
      description: 'Second call to a venue',
      is_active: false,
    });
    expect(savedInput().graph.nodes[1]).toEqual({
      id: 'data_1',
      type: 'data',
      position: { x: 40, y: 140 },
      data: { source: 'previous_calls' },
    });
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('previews it against a lead found by search: the live data and the instructions, then another lead', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    fireEvent.press(await screen.findByTestId('workflow-preview'));
    expect(screen.getByText('Preview · Venue follow-up')).toBeOnTheScreen();
    expect(await screen.findByText('Cafe Blue')).toBeOnTheScreen();
    expect(screen.getByText('Venue lead · Lucknow')).toBeOnTheScreen();
    await act(async () => press('preview-lead-v1'));
    expect(callsTo(docs.CrmAppCallWorkflowPreviewDocument)[0]?.[1]).toEqual({
      id: 'w1',
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
    });
    expect(
      within(screen.getByTestId('preview-data-previous_calls')).getByText('Previous calls'),
    ).toBeOnTheScreen();
    expect(screen.getByText('[{"outcome":"callback"}]')).toBeOnTheScreen();
    expect(screen.getByTestId('preview-instructions')).toHaveTextContent(
      'Workflow "Venue follow-up": ask about weekdays first.',
    );
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallWorkflowPreviewDocument, () => Promise.reject(new Error('Lead not found'))],
      ]),
    );
    press('preview-another');
    expect(await screen.findByTestId('preview-lead-v1')).toBeOnTheScreen();
    await act(async () => press('preview-lead-v1'));
    expect(screen.getByText('Lead not found')).toBeOnTheScreen();
    press('preview-sheet-close');
    expect(screen.queryByTestId('preview-sheet')).toBeNull();
  });

  it('says when the lead search finds no one', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          CrmAppLeadSearchDocument,
          () => ({ searchCrmLeads: { total: 0, page: 1, page_size: 25, rows: [] } }),
        ],
      ]),
    );
    renderWithTheme(<CallWorkflowEditorScreen />);
    fireEvent.press(await screen.findByTestId('workflow-preview'));
    expect(await screen.findByText('No leads found')).toBeOnTheScreen();
  });

  it('deletes it after the confirm and goes back', async () => {
    renderWithTheme(<CallWorkflowEditorScreen />);
    fireEvent.press(await screen.findByTestId('workflow-delete'));
    await act(async () => press('workflow-delete-dialog-confirm'));
    expect(callsTo(docs.CrmAppDeleteCallWorkflowDocument)[0]?.[1]).toEqual({ id: 'w1' });
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('says when the workflow is gone, and offers a retry when it cannot be read', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallWorkflowDocument, () => ({ crmCallWorkflow: null })],
      ]),
    );
    renderWithTheme(<CallWorkflowEditorScreen />);
    expect(await screen.findByText('This workflow no longer exists.')).toBeOnTheScreen();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallWorkflowDocument, () => Promise.reject(new Error('Server down'))],
      ]),
    );
    renderWithTheme(<CallWorkflowEditorScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    serve();
    await act(async () => press('state-retry'));
    expect(await screen.findByDisplayValue('Venue follow-up')).toBeOnTheScreen();
  });
});
