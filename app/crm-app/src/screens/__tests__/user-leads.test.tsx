import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import { announceBulkSend, announceLeadDeleted } from '@/features/wa-leads/leadEvents';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import * as docs from '@/graphql/userLeads';
import { CrmAppWaBroadcastsDocument } from '@/graphql/waBroadcasts';
import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { UserLeadEditorScreen } from '../user-leads/UserLeadEditorScreen';
import { UserLeadsScreen } from '../user-leads/UserLeadsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/features/leads-list/readFileBase64', () => ({ readFileBase64: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockParams: Record<string, unknown> | undefined = {};
let mockFocus: (() => void)[] = [];
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      mockFocus.push(fn);
      fn();
    }, [fn]),
}));

/** The WhatsApp leads: the list, its chips, and what can be done with many leads at once. */

const request = gqlRequest as jest.Mock;
const lead = (o: Record<string, unknown> = {}) => ({
  id: 'u1',
  phone: '919811000001',
  name: 'Asha',
  push_name: 'asha_r',
  imported_at: '2026-11-18T10:00:00.000Z',
  country: 'IN',
  city: 'Pune',
  area: 'Baner',
  user_type: 'Parent',
  tags: ['VIP', 'a', 'b'],
  ai_tags: ['runner'],
  stage: 'REPLIED',
  number_status: 'ON_WHATSAPP',
  is_duncit_user: true,
  do_not_campaign: false,
  opted_out_at: null,
  messages_sent: 2,
  messages_received: 1,
  group_messages: 5,
  last_received_at: '2026-11-19T10:00:00.000Z',
  last_message_at: '2026-11-20T10:00:00.000Z',
  last_message_text: 'Sounds good',
  source_communities: [{ jid: 'c1', name: 'Duncit Lucknow' }],
  source_groups: [
    { jid: 'g1', name: 'Runners', community_name: 'Duncit Lucknow' },
    { jid: 'g2', name: '' },
    { jid: 'g3', name: 'Foodies' },
  ],
  ...o,
});
const QUIET = lead({
  id: 'u2',
  phone: '919811000002',
  name: '',
  push_name: null,
  imported_at: null,
  country: null,
  city: null,
  area: null,
  user_type: null,
  tags: [],
  ai_tags: [],
  stage: 'NEW',
  number_status: 'UNKNOWN',
  is_duncit_user: false,
  do_not_campaign: true,
  last_received_at: null,
  last_message_at: null,
  last_message_text: null,
  source_communities: [],
  source_groups: [],
});
const LISTS = [
  { id: 'l1', name: 'Campaign', description: '', kind: 'MANUAL', leads_count: 1, filter: null },
];
const FACETS = {
  cities: [{ value: 'Pune', label: 'Pune', count: 3 }],
  areas: [],
  states: [],
  countries: [],
  user_types: [{ value: 'Parent', label: 'Parent', count: 2 }],
  languages: [],
  tags: [{ value: 'VIP', label: 'VIP', count: 1 }],
  groups: [],
  communities: [],
  stages: [],
};
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const lastInput = () => callsTo(docs.CrmAppUserLeadsDocument).at(-1)?.[1].input;
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };
const loaded = () => screen.findByTestId('user-lead-row-u1', {}, SLOW);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockFocus = [];
  useLeadsView.getState().clear();
  answers = new Map<unknown, Handler>([
    [
      docs.CrmAppUserLeadStatsDocument,
      () => ({
        waLeadStats: {
          total_leads: 125000,
          total_communities: 2,
          total_groups: 3,
          total_contacts: 4,
        },
      }),
    ],
    [docs.CrmAppUserLeadsDocument, () => ({ waUserLeads: { total: 30, items: [lead(), QUIET] } })],
    [docs.CrmAppUserLeadFacetsDocument, () => ({ waLeadFacets: FACETS })],
    [ops.CrmAppWaLeadListsDocument, () => ({ waLeadLists: LISTS })],
    [ops.CrmAppWaAiJobDocument, () => ({ waAiJob: null })],
    [
      ops.CrmAppWaOpsStatusDocument,
      () => ({
        waSafety: { health: 'OK', reasons: [] },
        waLogSummary: { open_errors: 0, open_warnings: 0 },
      }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('UserLeadsScreen — the leads', () => {
  it('shows the counts, the health and each lead with what is known about them', async () => {
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByTestId('kpi-communities')).toHaveProp('aria-label', 'Communities: 2');
    expect(screen.getByTestId('kpi-leads')).toHaveProp('aria-label', 'Leads: 1,25,000');
    expect(await screen.findByText('Nothing is limiting sending right now.')).toBeOnTheScreen();
    await loaded();
    expect(screen.getByText('Asha')).toBeOnTheScreen();
    expect(screen.getByText('on WhatsApp: asha_r')).toBeOnTheScreen();
    expect(screen.getByText('+919811000001')).toBeOnTheScreen();
    expect(screen.getByText('Baner · Pune · IN · Parent')).toBeOnTheScreen();
    expect(screen.getByText('VIP, a, b, +1')).toBeOnTheScreen();
    expect(screen.getByText('Community name: Duncit Lucknow')).toBeOnTheScreen();
    expect(screen.getByText(/^Last reply on: .*2026/)).toBeOnTheScreen();
    expect(screen.getByText(/^Added on: .*2026/)).toBeOnTheScreen();
    expect(screen.getByText('Runners · Community: Duncit Lucknow, g2, +1')).toBeOnTheScreen();
    expect(screen.getByText('On WhatsApp')).toBeOnTheScreen();
    expect(screen.getAllByText('No name')).toHaveLength(2);
    expect(screen.getByText('Left out of campaigns')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('user-lead-row-u1-open'));
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeadDetail', { id: 'u1' });
    fireEvent.press(screen.getByTestId('user-leads-new'));
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeadEditor', {});
  });

  it('marks someone who asked to stop, which says more than being left out of campaigns', async () => {
    const asked = lead({ opted_out_at: '2026-11-25T10:00:00.000Z', do_not_campaign: true });
    answers.set(docs.CrmAppUserLeadsDocument, () => ({
      waUserLeads: { total: 1, items: [asked] },
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(screen.getByText('Asked to stop')).toBeOnTheScreen();
    expect(screen.queryByText('Left out of campaigns')).toBeNull();
  });

  it('marks the tags AI set, and not one the person set too', async () => {
    const tagged = lead({ tags: ['Runner'], ai_tags: ['runner', 'parent'] });
    answers.set(docs.CrmAppUserLeadsDocument, () => ({
      waUserLeads: { total: 1, items: [tagged] },
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(screen.getByText('Runner, parent (Set by AI)')).toBeOnTheScreen();
  });

  it('sorts the list by the portal’s columns, newest first to start with', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(lastInput()).toMatchObject({ sort_by: 'imported_at', sort_dir: 'desc' });
    expect(screen.getByTestId('user-leads-sort')).toHaveProp(
      'aria-label',
      'Sorted by Added on, descending',
    );
    await press('user-leads-sort');
    // A tag is one of many on a lead: there is nothing to order by.
    expect(screen.queryByTestId('user-leads-sort-sheet-tags')).toBeNull();
    await press('user-leads-sort-sheet-city');
    await waitFor(
      () => expect(lastInput()).toMatchObject({ sort_by: 'city', sort_dir: 'asc', page: 1 }),
      SLOW,
    );
  });

  it('filters by the portal’s columns beside the advanced filter, and acts on exactly those leads', async () => {
    answers.set(docs.CrmAppExportUserLeadsDocument, () => ({ waExportUserLeads: 'UEsDBA==' }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-leads-filters');
    expect(screen.queryByTestId('user-leads-filter-last_message_text-value')).toBeNull();
    await press('user-leads-filter-stage-REPLIED');
    await press('user-leads-filter-number_status-ON_WHATSAPP');
    fireEvent.changeText(screen.getByTestId('user-leads-filter-tags-value'), 'VIP');
    await press('user-leads-filter-apply');
    const filters = [
      { field: 'stage', op: 'in', values: ['REPLIED'] },
      { field: 'tags', op: 'contains', value: 'VIP' },
      { field: 'number_status', op: 'in', values: ['ON_WHATSAPP'] },
    ];
    await waitFor(() => expect(lastInput()).toMatchObject({ filters, page: 1 }), SLOW);
    expect(screen.getByTestId('user-leads-active-stage')).toHaveTextContent(/^Stage: Replied/);
    await press('wa-leads-bar-all');
    await press('wa-leads-bar-send');
    expect(mockNav.navigate).toHaveBeenLastCalledWith('WaBulkSend', {
      selection: {
        all_matching: true,
        query: { search: null, filters, advanced: null, list_id: null },
      },
      count: 30,
    });
    await press('user-leads-export');
    expect(callsTo(docs.CrmAppExportUserLeadsDocument)[0]?.[1].query).toMatchObject({ filters });
    await press('user-leads-active-clear');
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent(
      'Tick leads to act on them',
    );
  });

  it('imports leads from a file and says how many were new', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///leads.xlsx', name: 'leads.xlsx' }],
    });
    (readFileBase64 as jest.Mock).mockResolvedValue('UEsDBA==');
    answers.set(docs.CrmAppImportUserLeadsDocument, () => ({
      waImportUserLeads: { imported: 4, duplicates: 1, skipped: 2 },
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    const reads = callsTo(docs.CrmAppUserLeadsDocument).length;
    const stats = callsTo(docs.CrmAppUserLeadStatsDocument).length;
    await press('user-leads-import');
    expect(readFileBase64).toHaveBeenCalledWith('file:///leads.xlsx');
    expect(callsTo(docs.CrmAppImportUserLeadsDocument)[0]?.[1]).toEqual({
      file_base64: 'UEsDBA==',
    });
    expect(await screen.findByTestId('user-leads-imported')).toHaveTextContent(
      /Imported 4 new, 1 already there, 2 with no valid number\./,
    );
    expect(callsTo(docs.CrmAppUserLeadsDocument)).toHaveLength(reads + 1);
    expect(callsTo(docs.CrmAppUserLeadStatsDocument)).toHaveLength(stats + 1);
  });

  it('says why a file could not be imported, and nothing when the person backs out', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock)
      .mockResolvedValueOnce({ canceled: true, assets: null })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///x.csv' }] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///x.csv' }] });
    (readFileBase64 as jest.Mock).mockResolvedValue('x');
    answers.set(docs.CrmAppImportUserLeadsDocument, () => {
      throw new Error('The file has no phone column');
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-leads-import');
    expect(callsTo(docs.CrmAppImportUserLeadsDocument)).toHaveLength(0);
    expect(screen.queryByTestId('user-leads-file-error')).toBeNull();
    await press('user-leads-import');
    expect(await screen.findByTestId('user-leads-file-error')).toHaveTextContent(
      /The file has no phone column/,
    );
    await press('user-leads-file-error-close');
    expect(screen.queryByTestId('user-leads-file-error')).toBeNull();
    // A failure that brings no words of its own.
    (readFileBase64 as jest.Mock).mockRejectedValue(new Error(''));
    await press('user-leads-import');
    expect(await screen.findByTestId('user-leads-file-error')).toHaveTextContent(
      /The file could not be imported\./,
    );
  });

  it('shares an Excel of everything the view matches', async () => {
    answers.set(docs.CrmAppExportUserLeadsDocument, () => ({ waExportUserLeads: 'UEsDBA==' }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('wa-quick-never');
    expect(screen.getByText('Export 30')).toBeOnTheScreen();
    await press('user-leads-export');
    expect(callsTo(docs.CrmAppExportUserLeadsDocument)[0]?.[1]).toEqual({
      query: {
        search: null,
        filters: [],
        advanced: {
          match: 'ALL',
          rules: [{ field: 'last_sent_at', op: 'is_empty' }],
          groups: [],
        },
        list_id: null,
      },
    });
    expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(
      'file:///cache/whatsapp-leads.xlsx',
      'UEsDBA==',
      { encoding: 'base64' },
    );
    expect(Sharing.shareAsync).toHaveBeenCalled();
  });

  it('says so when the phone cannot share the export, or it could not be read', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    answers.set(docs.CrmAppExportUserLeadsDocument, () => ({ waExportUserLeads: 'UEsDBA==' }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-leads-export');
    expect(await screen.findByTestId('user-leads-file-error')).toHaveTextContent(
      /This phone cannot share files\./,
    );
    answers.set(docs.CrmAppExportUserLeadsDocument, () => {
      throw new Error('Not allowed');
    });
    await press('user-leads-export');
    expect(await screen.findByText('Not allowed')).toBeOnTheScreen();
  });

  it('downloads the leads it has read, with the portal’s columns', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-leads-tools-open');
    expect(screen.queryByTestId('user-leads-tools-delete-all')).toBeNull();
    await press('user-leads-tools-download-loaded-csv');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-user-leads-loaded.csv');
    const [header, asha, quiet] = (text ?? '').split('\r\n');
    expect(header).toContain('Name,Phone,Stage,City,Area,Country,User type,Tags');
    expect(asha).toMatch(/^Asha,'\+919811000001,Replied,Pune,Baner,IN,Parent,"VIP, a, b, runner"/);
    expect(quiet).toMatch(/^—,'\+919811000002,New,—,—,—,—,,,,No,Yes,Not checked/);
  });

  it('searches, narrows with the chips, and reads the next page', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    fireEvent.changeText(screen.getByTestId('user-leads-search'), ' asha ');
    fireEvent.press(screen.getByTestId('wa-quick-never'));
    fireEvent.press(screen.getByTestId('wa-quick-duncit'));
    fireEvent.press(screen.getByTestId('wa-quick-notDuncit'));
    await waitFor(
      () =>
        expect(lastInput()).toEqual({
          search: 'asha',
          filters: [],
          advanced: {
            match: 'ALL',
            rules: [
              { field: 'last_sent_at', op: 'is_empty' },
              { field: 'is_duncit_user', op: 'is_false' },
            ],
            groups: [],
          },
          list_id: null,
          sort_by: 'imported_at',
          sort_dir: 'desc',
          page: 1,
          page_size: 25,
        }),
      SLOW,
    );
    await act(async () => fireEvent(screen.getByTestId('user-leads-list'), 'onEndReached'));
    await waitFor(() => expect(lastInput()).toMatchObject({ page: 2 }), SLOW);
  });

  it('reads the list again when the person comes back to it', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    const reads = callsTo(docs.CrmAppUserLeadsDocument).length;
    await act(async () => mockFocus.forEach((fn) => fn()));
    expect(callsTo(docs.CrmAppUserLeadsDocument)).toHaveLength(reads + 1);
  });

  it('says what an empty list means, with and without a filter, and retries a failed read', async () => {
    answers.set(docs.CrmAppUserLeadsDocument, () => ({ waUserLeads: { total: 0, items: [] } }));
    const { unmount } = renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText(/No WhatsApp leads yet/, {}, SLOW)).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-leads-bar')).toBeNull();
    fireEvent.press(screen.getByTestId('wa-quick-week'));
    expect(
      await screen.findByText('No lead matches. Remove a filter to see more.', {}, SLOW),
    ).toBeOnTheScreen();
    unmount();
    answers.set(docs.CrmAppUserLeadsDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText('offline', {}, SLOW)).toBeOnTheScreen();
  });

  it('opens on the section it was asked for', async () => {
    mockParams = { tab: 'lists' };
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByTestId('wa-list-l1')).toBeOnTheScreen();
    await press('user-leads-tab-leads');
    expect(await loaded()).toBeOnTheScreen();
  });

  it('shows the bulk sends in their own section, the counts above every section', async () => {
    answers.set(CrmAppWaBroadcastsDocument, () => ({ waBroadcasts: { total: 0, items: [] } }));
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByTestId('kpi-communities')).toBeOnTheScreen();
    await press('user-leads-tab-broadcasts');
    expect(await screen.findByText('No bulk sends yet.', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByTestId('kpi-communities')).toBeOnTheScreen();
    expect(screen.queryByTestId('user-leads-list')).toBeNull();
    await press('user-leads-tab-lists');
    expect(screen.getByTestId('kpi-communities')).toBeOnTheScreen();
  });
});

describe('UserLeadsScreen — many leads at once', () => {
  it('sends a message to the ticked leads, or to everyone who matches', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent(
      'Tick leads to act on them',
    );
    await press('user-lead-row-u1-tick');
    await press('wa-leads-bar-send');
    expect(mockNav.navigate).toHaveBeenLastCalledWith('WaBulkSend', {
      selection: { ids: ['u1'] },
      count: 1,
    });
    await press('wa-leads-bar-all');
    await press('wa-leads-bar-send');
    expect(mockNav.navigate).toHaveBeenLastCalledWith('WaBulkSend', {
      selection: {
        all_matching: true,
        query: { search: null, filters: [], advanced: null, list_id: null },
      },
      count: 30,
    });
  });

  it('starts the choice over when the view changes, so nobody unseen is acted on', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('wa-leads-bar-all');
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent('30 selected');
    await press('wa-quick-week');
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent(
      'Tick leads to act on them',
    );
  });

  it('starts the choice over once a bulk send took it', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    act(() => announceBulkSend());
    expect(screen.getByTestId('user-lead-row-u1-tick')).not.toBeChecked();
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent(
      'Tick leads to act on them',
    );
  });

  it('says that a lead was deleted from its own page', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(screen.queryByTestId('wa-leads-status')).toBeNull();
    act(() => announceLeadDeleted());
    expect(screen.getByTestId('wa-leads-status')).toHaveTextContent(/Deleted 1 lead\./);
  });

  it('counts rows in the order the list shows, and starts over in another one', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    const pickRows = async () => {
      await press('wa-leads-bar-rows');
      fireEvent.changeText(screen.getByTestId('wa-row-from'), '3');
      fireEvent.changeText(screen.getByTestId('wa-row-to'), '5');
      await press('wa-row-apply');
      expect(await screen.findByTestId('wa-leads-bar-status')).toHaveTextContent(/3 to 5|3–5/);
    };
    await pickRows();
    await press('user-leads-sort');
    await press('user-leads-sort-sheet-name');
    expect(screen.getByTestId('wa-leads-bar-status')).toHaveTextContent(
      'Tick leads to act on them',
    );
    await pickRows();
    await press('wa-leads-bar-send');
    expect(mockNav.navigate).toHaveBeenLastCalledWith('WaBulkSend', {
      selection: {
        query: {
          search: null,
          filters: [],
          advanced: null,
          list_id: null,
          sort_by: 'name',
          sort_dir: 'asc',
        },
        row_from: 3,
        row_to: 5,
      },
      count: 3,
    });
  });

  it('changes the same things on every ticked lead', async () => {
    answers.set(docs.CrmAppBulkUpdateUserLeadsDocument, () => ({ waBulkUpdateLeads: 2 }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('user-lead-row-u2-tick');
    await press('wa-leads-bar-edit');
    expect(screen.getByText('Edit 2 leads')).toBeOnTheScreen();
    await press('wa-bulk-submit');
    expect(await screen.findByText('Choose what to change.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppBulkUpdateUserLeadsDocument)).toHaveLength(0);
    fireEvent.press(await screen.findByTestId('wa-bulk-add-tags-option-VIP'));
    fireEvent.press(screen.getByTestId('wa-bulk-add-lists-l1'));
    fireEvent.press(screen.getByTestId('wa-bulk-stage-INTERESTED'));
    fireEvent.press(screen.getByTestId('wa-bulk-city-option-Pune'));
    fireEvent.press(screen.getByTestId('wa-bulk-campaign-EXCLUDE'));
    fireEvent.changeText(screen.getByTestId('wa-bulk-reason'), 'Asked by phone');
    await press('wa-bulk-submit');
    expect(callsTo(docs.CrmAppBulkUpdateUserLeadsDocument)[0]?.[1]).toEqual({
      input: {
        selection: { ids: ['u1', 'u2'] },
        add_tags: ['VIP'],
        add_list_ids: ['l1'],
        stage: 'INTERESTED',
        city: 'Pune',
        do_not_campaign: true,
        do_not_campaign_reason: 'Asked by phone',
      },
    });
    expect(await screen.findByTestId('wa-leads-status')).toHaveTextContent(/2 leads changed/);
    expect(screen.queryByTestId('wa-bulk-sheet')).toBeNull();
  });

  it('keeps the form with the reason when a bulk edit fails, and says when there is no manual list', async () => {
    answers.set(ops.CrmAppWaLeadListsDocument, () => ({ waLeadLists: [] }));
    answers.set(docs.CrmAppBulkUpdateUserLeadsDocument, () => {
      throw new Error('Too many leads');
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('wa-leads-bar-edit');
    expect(screen.getByText('No manual list yet. Create one in the Lists tab.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-bulk-user-type'), 'Par');
    fireEvent.press(await screen.findByTestId('wa-bulk-user-type-option-Parent'));
    await press('wa-bulk-submit');
    expect(await screen.findByTestId('wa-bulk-error')).toHaveTextContent('Too many leads');
    await press('wa-bulk-sheet-close');
  });

  it('tags the ticked leads with AI and reads the list again when it ends', async () => {
    let job: Record<string, unknown> | null = null;
    answers.set(ops.CrmAppWaAiJobDocument, () => ({ waAiJob: job }));
    answers.set(ops.CrmAppWaStartAiTaggingDocument, () => {
      // A short job: already done by the time it is read.
      job = {
        id: 'j1',
        mode: 'LEADS',
        status: 'DONE',
        total: 1,
        processed: 1,
        tagged: 1,
        error: null,
      };
      return { waStartAiTagging: job };
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('wa-leads-bar-tag');
    expect(callsTo(ops.CrmAppWaStartAiTaggingDocument)[0]?.[1]).toEqual({
      input: { mode: 'LEADS', selection: { ids: ['u1'] } },
    });
    expect(await screen.findByText('AI tagged 1 row')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppUserLeadsDocument).length).toBeGreaterThan(1);
  });

  it('says why AI tagging could not start, or how it failed', async () => {
    answers.set(ops.CrmAppWaStartAiTaggingDocument, () => {
      throw new Error('AI is switched off');
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('wa-leads-bar-tag');
    expect(await screen.findByTestId('wa-ai-error')).toHaveTextContent(/AI is switched off/);
    const failed = {
      id: 'j2',
      mode: 'LEADS',
      status: 'FAILED',
      total: 1,
      processed: 0,
      tagged: 0,
      error: null as string | null,
    };
    answers.set(ops.CrmAppWaAiJobDocument, () => ({ waAiJob: failed }));
    answers.set(ops.CrmAppWaStartAiTaggingDocument, () => ({ waStartAiTagging: failed }));
    await press('wa-ai-error-close');
    await press('wa-leads-bar-tag');
    expect(await screen.findByText('AI tagging stopped.')).toBeOnTheScreen();
  });

  it('says nothing about a job that had ended before the screen opened', async () => {
    answers.set(ops.CrmAppWaAiJobDocument, () => ({
      waAiJob: {
        id: 'j0',
        mode: 'LEADS',
        status: 'DONE',
        total: 9,
        processed: 9,
        tagged: 9,
        error: null,
      },
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(callsTo(ops.CrmAppWaAiJobDocument)).toHaveLength(1);
    expect(screen.queryByTestId('wa-ai-result')).toBeNull();
    expect(screen.queryByTestId('wa-ai-job')).toBeNull();
  });

  it('shows a job that is only starting, and the reason when it failed', async () => {
    const job = {
      id: 'j3',
      mode: 'LEADS',
      status: 'RUNNING',
      total: 0,
      processed: 0,
      tagged: 0,
      error: null as string | null,
    };
    let current = job;
    answers.set(ops.CrmAppWaAiJobDocument, () => ({ waAiJob: current }));
    answers.set(ops.CrmAppWaCancelAiTaggingDocument, () => {
      // It failed before the stop reached it.
      current = { ...job, status: 'FAILED', error: 'Out of credit' };
      return { waCancelAiTagging: current };
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    expect(screen.getByText('AI is reading leads')).toBeOnTheScreen();
    expect(screen.getByText('Starting')).toBeOnTheScreen();
    expect(screen.queryByText(/of 0 read/)).toBeNull();
    await press('wa-ai-cancel');
    expect(await screen.findByText('AI tagging stopped: Out of credit')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-ai-job')).toBeNull();
  });

  it('deletes the ticked leads after a yes', async () => {
    answers.set(docs.CrmAppDeleteUserLeadsDocument, () => ({ waDeleteUserLeads: 2 }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('user-lead-row-u2-tick');
    await press('wa-leads-bar-delete');
    expect(screen.getByText('Delete 2 leads?')).toBeOnTheScreen();
    await press('wa-leads-delete-confirm');
    expect(callsTo(docs.CrmAppDeleteUserLeadsDocument)[0]?.[1]).toEqual({ ids: ['u1', 'u2'] });
    expect(await screen.findByTestId('wa-leads-status')).toHaveTextContent(/Deleted 2 leads/);
    expect(screen.getByTestId('user-lead-row-u1-tick')).not.toBeChecked();
  });

  it('deletes every matching lead, telling the server how many were confirmed', async () => {
    answers.set(docs.CrmAppDeleteSelectedUserLeadsDocument, () => ({
      waDeleteSelectedUserLeads: 2,
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('wa-leads-bar-all');
    await press('wa-leads-bar-delete');
    await press('wa-leads-delete-confirm');
    const sent = callsTo(docs.CrmAppDeleteSelectedUserLeadsDocument)[0]?.[1] as {
      selection: { all_matching?: boolean };
      expected: number;
    };
    expect(sent.selection.all_matching).toBe(true);
    // Every match, not only the rows the list has loaded.
    expect(sent.expected).toBe(30);
    expect(await screen.findByTestId('wa-leads-status')).toHaveTextContent(/Deleted 2 leads/);
  });

  it('selects rows From to To and deletes just those', async () => {
    answers.set(docs.CrmAppDeleteSelectedUserLeadsDocument, () => ({
      waDeleteSelectedUserLeads: 1,
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('wa-leads-bar-rows');
    fireEvent.changeText(screen.getByTestId('wa-row-from'), '2');
    fireEvent.changeText(screen.getByTestId('wa-row-to'), '2');
    await press('wa-row-apply');
    expect(await screen.findByTestId('wa-leads-bar-status')).toHaveTextContent('Row 2 selected');
    await press('wa-leads-bar-delete');
    await press('wa-leads-delete-confirm');
    expect(callsTo(docs.CrmAppDeleteSelectedUserLeadsDocument)[0]?.[1]).toMatchObject({
      selection: { row_from: 2, row_to: 2 },
      expected: 1,
    });
  });

  it('refuses rows the view does not have, and closes without picking', async () => {
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('wa-leads-bar-rows');
    fireEvent.changeText(screen.getByTestId('wa-row-from'), '1');
    fireEvent.changeText(screen.getByTestId('wa-row-to'), '99');
    await press('wa-row-apply');
    expect(await screen.findByText(/The last row of this view is/)).toBeOnTheScreen();
    await press('wa-rows-sheet-close');
    expect(screen.queryByTestId('wa-row-from')).toBeNull();
  });

  it('keeps the dialog with the reason when a delete fails', async () => {
    answers.set(docs.CrmAppDeleteUserLeadsDocument, () => {
      throw new Error('Only CRM managers can delete');
    });
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-lead-row-u1-tick');
    await press('wa-leads-bar-delete');
    await press('wa-leads-delete-confirm');
    expect(await screen.findByTestId('wa-leads-delete-error')).toHaveTextContent(
      'Only CRM managers can delete',
    );
    await press('wa-leads-delete-cancel');
    expect(screen.queryByTestId('wa-leads-delete')).toBeNull();
  });

  it('cleans the data after a confirm and says what it removed, or why it could not', async () => {
    answers.set(docs.CrmAppCleanUserLeadsDocument, () => ({
      waCleanData: {
        removed_invalid: 2,
        removed_duplicates: 1,
        removed_contacts: 0,
        remaining: 9,
      },
    }));
    renderWithTheme(<UserLeadsScreen />);
    await loaded();
    await press('user-leads-clean');
    await press('user-leads-clean-dialog-confirm');
    expect(screen.getByTestId('user-leads-cleaned')).toHaveTextContent(
      'Removed 2 invalid, 1 duplicates and 0 contacts; 9 leads remain.',
    );
    answers.set(docs.CrmAppCleanUserLeadsDocument, () => {
      throw new Error('Only CRM managers can clean data');
    });
    await press('user-leads-clean');
    await press('user-leads-clean-dialog-confirm');
    expect(screen.getByTestId('user-leads-clean-dialog-error')).toHaveTextContent(
      'Only CRM managers can clean data',
    );
    await press('user-leads-clean-dialog-cancel');
  });
});

describe('UserLeadEditorScreen', () => {
  it('adds a lead by hand, refusing a number without digits first', async () => {
    answers.set(docs.CrmAppCreateUserLeadDocument, () => ({ waCreateUserLead: { id: 'u9' } }));
    renderWithTheme(<UserLeadEditorScreen />);
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'New user lead' });
    fireEvent.changeText(screen.getByTestId('user-lead-phone'), '+');
    fireEvent.press(screen.getByTestId('user-lead-save'));
    expect(await screen.findByText('Enter a phone number with its country code')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('user-lead-phone'), ' 919811000002 ');
    await press('user-lead-save');
    expect(callsTo(docs.CrmAppCreateUserLeadDocument)[0]?.[1]).toEqual({
      input: { phone: '919811000002', name: null },
    });
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('edits a lead it loaded, and shows the server’s refusal', async () => {
    mockParams = { id: 'u1' };
    answers.set(docs.CrmAppUserLeadDocument, () => ({ waUserLead: lead() }));
    answers.set(docs.CrmAppUpdateUserLeadDocument, () => {
      throw new Error('That number is already a lead');
    });
    renderWithTheme(<UserLeadEditorScreen />);
    expect(await screen.findByDisplayValue('Asha')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('user-lead-name'), 'Asha Rao');
    await press('user-lead-save');
    expect(callsTo(docs.CrmAppUpdateUserLeadDocument)[0]?.[1]).toEqual({
      id: 'u1',
      input: { phone: '919811000001', name: 'Asha Rao' },
    });
    expect(screen.getByTestId('user-lead-save-error')).toHaveTextContent(
      'That number is already a lead',
    );
    expect(mockNav.goBack).not.toHaveBeenCalled();
  });
});
