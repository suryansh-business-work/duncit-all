import { act, fireEvent, screen } from '@testing-library/react-native';

import { useLeadsView } from '@/features/wa-leads/viewStore';
import * as docs from '@/graphql/userLeads';
import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { useLocaleStore } from '@/stores/locale.store';
import { renderWithTheme } from '@/test-utils';
import { UserLeadsScreen } from '../user-leads/UserLeadsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { tab: 'lists' } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** The lead lists: made by hand, kept from a filter, or suggested by AI. */

const request = gqlRequest as jest.Mock;
const SMART_FILTER = {
  match: 'ALL',
  rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }],
  groups: [],
};
const list = (o: Record<string, unknown> = {}) => ({
  id: 'l1',
  name: 'Campaign',
  description: 'For tomorrow',
  kind: 'MANUAL',
  leads_count: 1,
  sendable_count: 1,
  updated_at: '2026-11-29T10:00:00.000Z',
  filter: null,
  ...o,
});
let lists: ReturnType<typeof list>[];
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };

beforeEach(() => {
  jest.clearAllMocks();
  useLeadsView.getState().clear();
  lists = [
    list(),
    list({
      id: 'l2',
      name: 'Pune people',
      description: '',
      kind: 'SMART',
      leads_count: 12,
      sendable_count: 0,
      updated_at: null,
      filter: SMART_FILTER,
    }),
    list({ id: 'l3', name: 'Later', kind: 'NEW_KIND' }),
  ];
  answers = new Map<unknown, Handler>([
    [ops.CrmAppWaLeadListsDocument, () => ({ waLeadLists: lists })],
    [docs.CrmAppUserLeadsDocument, () => ({ waUserLeads: { total: 0, items: [] } })],
    [docs.CrmAppSaveUserLeadListDocument, () => ({ waSaveLeadList: { id: 'l9', name: 'x' } })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

afterEach(() => useLocaleStore.setState({ catalogue: {} }));

describe('The lead lists', () => {
  it('shows how each list is made, how many it holds and how many can be written to', async () => {
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText('Campaign')).toBeOnTheScreen();
    expect(screen.getByText('By hand')).toBeOnTheScreen();
    expect(screen.getByText('Saved filter')).toBeOnTheScreen();
    expect(screen.getByText('Unknown')).toBeOnTheScreen();
    expect(screen.getByText('City is any of Pune')).toBeOnTheScreen();
    expect(screen.getByText('12 leads')).toBeOnTheScreen();
    expect(screen.getByText('0 can get a bulk send')).toBeOnTheScreen();
    expect(screen.getAllByText(/Changed on/)).toHaveLength(2);
    // Nobody in it may be written to.
    expect(screen.getByTestId('wa-list-l2-send')).toBeDisabled();
  });

  it('opens a list in the leads, and sends a message to one', async () => {
    useLeadsView.getState().toggle('week');
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-list-l1-send');
    expect(mockNav.navigate).toHaveBeenCalledWith('WaBulkSend', {
      selection: { all_matching: true, query: { list_id: 'l1' } },
      count: 1,
    });
    await press('wa-list-l2-open');
    expect(await screen.findByText('List: Pune people', {}, SLOW)).toBeOnTheScreen();
    // With all of its leads, whatever was filtered before.
    expect(useLeadsView.getState().quick).toEqual([]);
  });

  it('makes a list by hand, and edits one with its kind and filter kept', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-lists-add');
    expect(screen.getAllByText('New list').length).toBeGreaterThan(1);
    fireEvent.changeText(screen.getByTestId('wa-list-name'), 'VIPs');
    fireEvent.changeText(screen.getByTestId('wa-list-description'), 'Best ones');
    await press('wa-list-dialog-submit');
    expect(callsTo(docs.CrmAppSaveUserLeadListDocument)[0]?.[1]).toEqual({
      id: null,
      input: { name: 'VIPs', description: 'Best ones', kind: 'MANUAL', filter: null },
    });
    expect(await screen.findByTestId('wa-lists-status')).toHaveTextContent(/List “VIPs” saved/);
    expect(callsTo(ops.CrmAppWaLeadListsDocument)).toHaveLength(2);

    await press('wa-list-l2-edit');
    expect(screen.getByText('Edit list')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-list-name'), 'Pune only');
    await press('wa-list-dialog-submit');
    expect(callsTo(docs.CrmAppSaveUserLeadListDocument)[1]?.[1]).toEqual({
      id: 'l2',
      input: { name: 'Pune only', description: '', kind: 'SMART', filter: SMART_FILTER },
    });
    await press('wa-list-l3-edit');
    await press('wa-list-dialog-cancel');
    expect(screen.queryByTestId('wa-list-dialog')).toBeNull();
  });

  it('deletes a list after a yes, or says why it could not', async () => {
    answers.set(docs.CrmAppDeleteUserLeadListDocument, () => {
      throw new Error('A bulk send uses this list');
    });
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-list-l1-delete');
    expect(screen.getByText('Only the list is deleted. Its leads stay.')).toBeOnTheScreen();
    await press('wa-list-delete-confirm');
    expect(await screen.findByTestId('wa-list-delete-error')).toHaveTextContent(
      'A bulk send uses this list',
    );
    answers.set(docs.CrmAppDeleteUserLeadListDocument, () => ({ waDeleteLeadList: true }));
    await press('wa-list-delete-confirm');
    expect(callsTo(docs.CrmAppDeleteUserLeadListDocument).at(-1)?.[1]).toEqual({ id: 'l1' });
    expect(await screen.findByTestId('wa-lists-status')).toHaveTextContent(
      /List “Campaign” deleted/,
    );
    await press('wa-list-l3-delete');
    expect(screen.queryByTestId('wa-list-delete-error')).toBeNull();
    await press('wa-list-delete-cancel');
  });

  it('says when there are none, and retries a failed read', async () => {
    lists = [];
    const { unmount } = renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText('No lists yet')).toBeOnTheScreen();
    unmount();
    answers.set(ops.CrmAppWaLeadListsDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
  });
});

describe('Suggest with AI', () => {
  it('asks once as it opens, and saves the one picked', async () => {
    answers.set(docs.CrmAppSuggestUserLeadListsDocument, () => ({
      waAiSuggestLists: [
        {
          name: 'Parents in Pune',
          description: 'Write about kids’ pods',
          leads_count: 6,
          filter: SMART_FILTER,
        },
      ],
    }));
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-lists-suggest');
    expect(await screen.findByText('Parents in Pune')).toBeOnTheScreen();
    expect(screen.getByText('6 leads')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppSuggestUserLeadListsDocument)).toHaveLength(1);
    await press('wa-suggestion-Parents in Pune-save');
    expect(screen.getByTestId('wa-list-name')).toHaveProp('value', 'Parents in Pune');
    await press('wa-list-dialog-submit');
    expect(callsTo(docs.CrmAppSaveUserLeadListDocument)[0]?.[1]).toMatchObject({
      id: null,
      input: { kind: 'AI', filter: SMART_FILTER },
    });
    expect(await screen.findByTestId('wa-suggest-saved')).toBeOnTheScreen();
    await press('wa-suggestion-Parents in Pune-save');
    await press('wa-list-dialog-cancel');
    await press('wa-suggest-sheet-close');
    expect(screen.queryByTestId('wa-suggest-sheet')).toBeNull();
  });

  it('does not pay for a second answer when the translations arrive meanwhile', async () => {
    answers.set(docs.CrmAppSuggestUserLeadListsDocument, () => ({ waAiSuggestLists: [] }));
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-lists-suggest');
    expect(await screen.findByText(/AI found no useful list yet/)).toBeOnTheScreen();
    await act(async () =>
      useLocaleStore.setState({ catalogue: { 'crmWaLeads.lists.suggestAgain': 'Once more' } }),
    );
    expect(screen.getByText('Once more')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppSuggestUserLeadListsDocument)).toHaveLength(1);
  });

  it('says when AI found nothing or failed, and can ask again', async () => {
    answers.set(docs.CrmAppSuggestUserLeadListsDocument, () => ({ waAiSuggestLists: [] }));
    renderWithTheme(<UserLeadsScreen />);
    await screen.findByText('Campaign');
    await press('wa-lists-suggest');
    expect(await screen.findByText(/AI found no useful list yet/)).toBeOnTheScreen();
    answers.set(docs.CrmAppSuggestUserLeadListsDocument, () => {
      throw new Error('AI is off');
    });
    await press('wa-suggest-again');
    expect(await screen.findByTestId('wa-suggest-error')).toHaveTextContent(/AI is off/);
    expect(screen.queryByText(/AI found no useful list yet/)).toBeNull();
  });
});
