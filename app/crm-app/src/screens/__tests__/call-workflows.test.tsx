import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import * as docs from '@/graphql/callWorkflows';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { CallWorkflowsScreen } from '../call-workflows/CallWorkflowsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockFocus: (() => void) | null = null;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]);
  },
}));

/** CRM › AI Call Prompts › Dynamic Content: the list, its search, the Active switch and Delete. */

const request = gqlRequest as jest.Mock;
const ROWS = [
  {
    id: 'w1',
    name: 'Venue follow-up',
    entry_conditions: 'The owner asks about weekdays',
    is_active: true,
  },
  { id: 'w2', name: 'Host intro', entry_conditions: 'A new host picks up', is_active: false },
];
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppCallWorkflowsDocument) return { crmCallWorkflows: ROWS };
    if (doc === docs.CrmAppSetCallWorkflowActiveDocument)
      return { setCrmCallWorkflowActive: { id: vars.id, is_active: vars.is_active } };
    if (doc === docs.CrmAppDeleteCallWorkflowDocument) return { deleteCrmCallWorkflow: true };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus = null;
  serve();
});

describe('CallWorkflowsScreen', () => {
  it('lists the workflows with when the AI picks them, and opens one or a new one', async () => {
    renderWithTheme(<CallWorkflowsScreen />);
    expect(await screen.findByText('Venue follow-up')).toBeOnTheScreen();
    expect(screen.getByText('The owner asks about weekdays')).toBeOnTheScreen();
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Dynamic Content' });
    expect(callsTo(docs.CrmAppCallWorkflowsDocument)[0]?.[1]).toEqual({ filter: { search: null } });
    expect(screen.getByLabelText('Offer Venue follow-up on AI calls')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('workflow-row-w2'));
    expect(mockNav.navigate).toHaveBeenCalledWith('CallWorkflowEditor', { id: 'w2' });
    fireEvent.press(screen.getByTestId('workflows-add'));
    expect(mockNav.navigate).toHaveBeenCalledWith('CallWorkflowEditor', {});
  });

  it('searches on the server, reads again when pulled down or focused again, not on the first focus', async () => {
    renderWithTheme(<CallWorkflowsScreen />);
    await screen.findByText('Venue follow-up');
    expect(callsTo(docs.CrmAppCallWorkflowsDocument)).toHaveLength(1);
    fireEvent.changeText(screen.getByTestId('workflows-search'), '  venue ');
    await waitFor(() =>
      expect(callsTo(docs.CrmAppCallWorkflowsDocument).at(-1)?.[1]).toEqual({
        filter: { search: 'venue' },
      }),
    );
    const before = callsTo(docs.CrmAppCallWorkflowsDocument).length;
    await act(async () => screen.getByTestId('workflows-list').props.onRefresh());
    await act(async () => mockFocus?.());
    expect(callsTo(docs.CrmAppCallWorkflowsDocument)).toHaveLength(before + 2);
  });

  it('switches a workflow off from its row and reads the list again, and says why a switch failed', async () => {
    renderWithTheme(<CallWorkflowsScreen />);
    await screen.findByText('Venue follow-up');
    await act(async () => fireEvent.press(screen.getByTestId('workflow-active-w1')));
    expect(callsTo(docs.CrmAppSetCallWorkflowActiveDocument)[0]?.[1]).toEqual({
      id: 'w1',
      is_active: false,
    });
    expect(callsTo(docs.CrmAppCallWorkflowsDocument)).toHaveLength(2);
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppSetCallWorkflowActiveDocument, () => Promise.reject(new Error('Not allowed'))],
      ]),
    );
    await act(async () => fireEvent.press(screen.getByTestId('workflow-active-w2')));
    expect(callsTo(docs.CrmAppSetCallWorkflowActiveDocument)[1]?.[1]).toEqual({
      id: 'w2',
      is_active: true,
    });
    expect(screen.getByTestId('workflows-error')).toHaveTextContent(/Not allowed/);
  });

  it('deletes a workflow only after the confirm, keeps a failure in the dialog, and reads the list again', async () => {
    renderWithTheme(<CallWorkflowsScreen />);
    fireEvent.press(await screen.findByTestId('workflow-delete-w1'));
    expect(
      screen.getByText(
        'Delete "Venue follow-up"? Calls already running keep their copy. This cannot be undone.',
      ),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('workflow-delete-dialog-cancel'));
    expect(screen.queryByTestId('workflow-delete-dialog')).toBeNull();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppDeleteCallWorkflowDocument, () => Promise.reject(new Error('In use'))],
      ]),
    );
    fireEvent.press(screen.getByTestId('workflow-delete-w1'));
    await act(async () => fireEvent.press(screen.getByTestId('workflow-delete-dialog-confirm')));
    expect(screen.getByTestId('workflow-delete-dialog-error')).toHaveTextContent('In use');
    serve();
    const before = callsTo(docs.CrmAppCallWorkflowsDocument).length;
    await act(async () => fireEvent.press(screen.getByTestId('workflow-delete-dialog-confirm')));
    expect(callsTo(docs.CrmAppDeleteCallWorkflowDocument).at(-1)?.[1]).toEqual({ id: 'w1' });
    expect(screen.queryByTestId('workflow-delete-dialog')).toBeNull();
    expect(callsTo(docs.CrmAppCallWorkflowsDocument)).toHaveLength(before + 1);
  });

  it('sends one delete however often Delete is pressed while it runs', async () => {
    let finish: (value: unknown) => void = () => undefined;
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppDeleteCallWorkflowDocument, () => new Promise((resolve) => (finish = resolve))],
      ]),
    );
    renderWithTheme(<CallWorkflowsScreen />);
    fireEvent.press(await screen.findByTestId('workflow-delete-w2'));
    fireEvent.press(screen.getByTestId('workflow-delete-dialog-confirm'));
    fireEvent.press(screen.getByTestId('workflow-delete-dialog-confirm'));
    await act(async () => finish({ deleteCrmCallWorkflow: true }));
    expect(callsTo(docs.CrmAppDeleteCallWorkflowDocument)).toHaveLength(1);
    expect(screen.queryByTestId('workflow-delete-dialog')).toBeNull();
  });

  it('says when there is no workflow yet, and offers a retry when the list cannot be read', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallWorkflowsDocument, () => ({ crmCallWorkflows: [] })],
      ]),
    );
    renderWithTheme(<CallWorkflowsScreen />);
    expect(
      await screen.findByText(
        'No Dynamic Content yet. Tap "Add Dynamic Content" to make your first call workflow.',
      ),
    ).toBeOnTheScreen();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallWorkflowsDocument, () => Promise.reject(new Error('Server down'))],
      ]),
    );
    await act(async () => screen.getByTestId('workflows-list').props.onRefresh());
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    serve();
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(within(screen.getByTestId('workflows-list')).getByText('Host intro')).toBeOnTheScreen();
  });
});
