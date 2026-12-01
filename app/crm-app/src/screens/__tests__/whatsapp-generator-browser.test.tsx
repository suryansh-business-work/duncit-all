import * as FileSystem from 'expo-file-system/legacy';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { WaAccount } from '@/features/wa/types';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
import * as docs from '@/graphql/whatsappGenerator';
import * as ops from '@/graphql/waOps';
import { CrmAppUserLeadStatsDocument } from '@/graphql/userLeads';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme, waAccount } from '@/test-utils';
import { WhatsAppGeneratorScreen } from '../whatsapp-generator/WhatsAppGeneratorScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: {} }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** The browser of what was extracted: Users, Groups and Communities. */

const request = gqlRequest as jest.Mock;
const SALES = waAccount();
const PUNE = waAccount({ id: 'acc2', phone: '919800000002', name: 'Duncit Pune' });
let accounts: WaAccount[];
const contact = (o: Record<string, unknown> = {}) => ({
  id: 'u1',
  phone: '919000000001',
  display_name: 'Ravi Kumar',
  push_name: 'ravi_k',
  verified_name: 'Ravi Stores',
  number_hidden: false,
  country: 'India',
  groups: [
    { jid: 'g1@g.us', name: 'Bandra Brunch Club', is_admin: true },
    { jid: 'g2@g.us', name: '', is_admin: false },
    { jid: 'g3@g.us', name: 'Runners', is_admin: false },
  ],
  communities: [
    { jid: 'c1@g.us', name: 'Mumbai Foodies' },
    { jid: 'c2@g.us', name: '' },
  ],
  groups_count: 3,
  admin_of: 1,
  messages_count: 4,
  last_message_at: '2026-11-21T10:00:00.000Z',
  last_message_text: 'Who is coming on Sunday?',
  is_business: true,
  is_my_contact: true,
  is_blocked: true,
  is_lead: true,
  is_duncit_user: true,
  duncit_user: { user_id: 'd1', full_name: 'Ravi K' },
  accounts: ['919812345678'],
  extracted_at: '2026-11-22T10:00:00.000Z',
  ...o,
});
const NOBODY = contact({
  id: 'u2',
  phone: '',
  display_name: '',
  push_name: null,
  verified_name: null,
  number_hidden: true,
  country: null,
  groups: [],
  admin_of: 0,
  last_message_at: null,
  last_message_text: null,
  is_business: false,
  is_my_contact: false,
  is_blocked: false,
  is_lead: false,
  is_duncit_user: false,
  duncit_user: null,
  accounts: [],
  communities: [],
  groups_count: 0,
  messages_count: 0,
  extracted_at: null,
});
const GROUP = {
  id: 'g1',
  group_jid: 'g1@g.us',
  name: 'Bandra Brunch Club',
  community_name: 'Mumbai Foodies',
  members_count: 40,
  visible_members: 31,
  is_announce: true,
  is_admin: true,
  group_created_at: null,
  synced_at: null,
  ai_city: 'Mumbai',
  ai_area: null,
  ai_topic: null,
  ai_tags: ['food', 'brunch'],
  ai_user_type: null,
  accounts: ['919812345678'],
};
const COMMUNITY = {
  id: 'c1',
  community_jid: 'c1@g.us',
  name: 'Mumbai Foodies',
  groups_count: 4,
  members_count: 120,
  accounts: ['919812345678'],
};
const LISTS = [
  { id: 'l1', name: 'Campaign', description: '', kind: 'MANUAL', leads_count: 1, filter: null },
  { id: 'l2', name: 'Smart one', description: '', kind: 'SMART', leads_count: 1, filter: null },
];

type Input = Record<string, unknown> & { page: number };
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const lastInput = (doc: unknown) => callsTo(doc).at(-1)?.[1].input as Input;
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const settle = (doc: unknown, input: Record<string, unknown>) =>
  waitFor(() => expect(lastInput(doc)).toMatchObject(input), { timeout: 3000 });

const setUp = () => {
  jest.clearAllMocks();
  accounts = [SALES];
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappAccountsDocument, () => ({ waAccounts: accounts })],
    [docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } })],
    [docs.CrmAppWhatsappConnectDocument, () => ({ waConnect: { id: 'default' } })],
    [docs.CrmAppWhatsappExtractionDocument, () => ({ waExtraction: null })],
    [
      docs.CrmAppWhatsappContactsDocument,
      () => ({ waContacts: { total: 40, items: [contact(), NOBODY] } }),
    ],
    [docs.CrmAppWhatsappGroupsDocument, () => ({ waGroups: { total: 1, items: [GROUP] } })],
    [
      docs.CrmAppWhatsappCommunitiesDocument,
      () => ({ waCommunities: { total: 1, items: [COMMUNITY] } }),
    ],
    [
      docs.CrmAppWhatsappContactFacetsDocument,
      () => ({
        waContactFacets: {
          accounts: [{ value: '919812345678', label: '+919812345678', count: 40 }],
          groups: [
            { value: 'g1@g.us', label: 'Bandra Brunch Club', count: 12 },
            { value: 'g3@g.us', label: 'Runners', count: 3 },
          ],
          communities: [{ value: 'c1@g.us', label: 'Mumbai Foodies', count: 30 }],
          countries: [
            { value: 'IN', label: 'India', count: 30 },
            { value: 'AE', label: 'United Arab Emirates', count: 2 },
          ],
        },
      }),
    ],
    [ops.CrmAppWaLeadListsDocument, () => ({ waLeadLists: LISTS })],
    [
      ops.CrmAppWaOpsStatusDocument,
      () => ({
        waSafety: { health: 'CAUTION', reasons: ['NEAR_DAILY_LIMIT'] },
        waLogSummary: { open_errors: 1, open_warnings: 2 },
      }),
    ],
    [ops.CrmAppWaAiJobDocument, () => ({ waAiJob: null })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
};

/**
 * The first draw of the whole screen also loads everything it is made of, which takes most of a
 * busy machine's time under coverage. It is drawn once before the tests, so none of their waits
 * pays for it.
 */
beforeAll(async () => {
  setUp();
  renderWithTheme(<WhatsAppGeneratorScreen />);
  await screen.findByText('Ravi Kumar', {}, { timeout: 45_000 });
  screen.unmount();
  useWaExtraction.getState().stop();
}, 60_000);

beforeEach(setUp);

afterEach(() => {
  useWaExtraction.getState().stop();
});

describe('WhatsApp Lead Generator — people', () => {
  it('shows each person with their names, groups, flags and last message', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Ravi Kumar', {}, { timeout: 3000 })).toBeOnTheScreen();
    expect(screen.getByText('WhatsApp: ravi_k')).toBeOnTheScreen();
    expect(screen.getByText('Verified: Ravi Stores')).toBeOnTheScreen();
    expect(screen.getByText('+919000000001 · India')).toBeOnTheScreen();
    expect(screen.getByText('Bandra Brunch Club (Admin), g2@g.us, +1 more')).toBeOnTheScreen();
    expect(screen.getByText('On Duncit as Ravi K')).toBeOnTheScreen();
    expect(screen.getByText('Blocked')).toBeOnTheScreen();
    expect(screen.getByText('Communities: Mumbai Foodies, c2@g.us')).toBeOnTheScreen();
    expect(screen.getByText('Group count: 3 · Messages: 4')).toBeOnTheScreen();
    expect(screen.getByText(/^Extracted on: .*2026/)).toBeOnTheScreen();
    expect(screen.getByText(/Who is coming on Sunday\?/)).toBeOnTheScreen();
    expect(screen.getAllByText('Account: Duncit Sales (+919812345678)')).toHaveLength(1);
    // Someone WhatsApp hides: no name, no number, no flags.
    expect(screen.getByText('No name')).toBeOnTheScreen();
    expect(screen.getByText('Number hidden by WhatsApp')).toBeOnTheScreen();
    expect(screen.getByText('40 results')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-contact-u1-open'));
    expect(mockNav.navigate).toHaveBeenCalledWith('WaContact', { id: 'u1' });
  });

  it('shows the number’s health, and opens the limits and the logs', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Sending health: Careful')).toBeOnTheScreen();
    expect(screen.getByText('Close to today’s limit')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-limits'));
    expect(mockNav.navigate).toHaveBeenCalledWith('WaSafety');
    expect(screen.getByTestId('wa-logs')).toHaveProp('aria-label', 'Logs, 3 open problems');
    fireEvent.press(screen.getByTestId('wa-logs'));
    expect(mockNav.navigate).toHaveBeenCalledWith('WaLogs');
  });

  it('filters by group, community and the one-tap filters, says what is on, and clears', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(screen.getByText('No quick filter is on.')).toBeOnTheScreen();
    await press('wa-filters-open');
    fireEvent.changeText(await screen.findByTestId('wa-filter-group-input'), 'runners');
    expect(screen.queryByTestId('wa-filter-group-option-g1@g.us')).toBeNull();
    fireEvent.press(screen.getByTestId('wa-filter-group-option-g3@g.us'));
    fireEvent.press(screen.getByTestId('wa-filter-community-option-c1@g.us'));
    fireEvent.press(screen.getByTestId('wa-filter-named'));
    fireEvent.press(screen.getByTestId('wa-filter-admins'));
    await press('wa-filters-apply');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      page: 1,
      group_jid: 'g3@g.us',
      community_jid: 'c1@g.us',
      filters: [
        { field: 'has_name', op: 'is_true' },
        { field: 'admin_of', op: 'gte', value: '1' },
      ],
    });
    expect(
      screen.getByText(
        '4 filters on: Group: Runners, Community: Mumbai Foodies, Only with a name, Group admins',
      ),
    ).toBeOnTheScreen();
    await press('wa-filters-reset');
    await settle(docs.CrmAppWhatsappContactsDocument, { filters: [], group_jid: null });
  });

  it('sorts by the columns the server can order by, both ways, and goes back to its own order', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(lastInput(docs.CrmAppWhatsappContactsDocument)).toMatchObject({
      sort_by: null,
      sort_dir: null,
    });
    await press('wa-users-sort');
    expect(screen.getByTestId('wa-users-sort-sheet-default')).toBeChecked();
    // Not in the server's sort list.
    expect(screen.queryByTestId('wa-users-sort-sheet-is_blocked')).toBeNull();
    await press('wa-users-sort-sheet-messages_count');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      sort_by: 'messages_count',
      sort_dir: 'desc',
      page: 1,
    });
    expect(screen.getByTestId('wa-users-sort')).toHaveProp(
      'aria-label',
      'Sorted by Messages, descending',
    );
    await press('wa-users-sort-sheet-asc');
    await settle(docs.CrmAppWhatsappContactsDocument, { sort_dir: 'asc' });
    await press('wa-users-sort-sheet-default');
    await settle(docs.CrmAppWhatsappContactsDocument, { sort_by: null });
  });

  it('filters by column on top of the quick filters, in words, and adds exactly those people', async () => {
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => ({
      waAddContactsToLeads: { added: 40, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-filters-open');
    fireEvent.press(screen.getByTestId('wa-filter-named'));
    await press('wa-filters-apply');
    await press('wa-users-filters');
    await press('wa-users-filter-country-IN');
    await press('wa-users-filter-country-AE');
    await press('wa-users-filter-phone-op-ne');
    fireEvent.changeText(screen.getByTestId('wa-users-filter-phone-value'), '919000000001');
    await press('wa-users-filter-is_lead-true');
    await press('wa-users-filter-messages_count-op-between');
    fireEvent.changeText(screen.getByTestId('wa-users-filter-messages_count-value'), '2');
    fireEvent.changeText(screen.getByTestId('wa-users-filter-messages_count-value-to'), '9');
    await press('wa-users-filter-apply');
    const filters = [
      { field: 'phone', op: 'ne', value: '919000000001' },
      { field: 'country', op: 'in', values: ['IN', 'AE'] },
      { field: 'is_lead', op: 'is_true' },
      { field: 'messages_count', op: 'between', values: ['2', '9'] },
      { field: 'has_name', op: 'is_true' },
    ];
    await settle(docs.CrmAppWhatsappContactsDocument, { filters, page: 1 });
    expect(screen.getByTestId('wa-users-active-country')).toHaveTextContent(
      /^Country: India, United Arab Emirates/,
    );
    expect(screen.getByTestId('wa-users-active-messages_count')).toHaveTextContent(
      /^Messages: 2 – 9/,
    );
    expect(screen.getByText('1 filter on: Only with a name')).toBeOnTheScreen();
    await press('wa-users-bar-all');
    await press('wa-users-bar-add');
    await press('wa-add-submit');
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1].input.selection).toEqual({
      all_matching: true,
      query: { search: null, filters, group_jid: null, community_jid: null },
    });
    await press('wa-add-sheet-close');
    await press('wa-users-active-phone');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      filters: filters.filter((item) => item.field !== 'phone'),
    });
    // The quick filters stay when the column filters go.
    await press('wa-users-active-clear');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      filters: [{ field: 'has_name', op: 'is_true' }],
    });
  });

  it('shows all of a group’s people, whatever was filtered by column before', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-users-filters');
    await press('wa-users-filter-is_blocked-true');
    await press('wa-users-filter-apply');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      filters: [{ field: 'is_blocked', op: 'is_true' }],
    });
    await press('wa-tab-groups');
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    await press('wa-group-g1-open');
    await settle(docs.CrmAppWhatsappContactsDocument, { group_jid: 'g1@g.us', filters: [] });
  });

  it('downloads every person of the view, page by page, with the portal’s columns', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-users-sort');
    await press('wa-users-sort-sheet-phone');
    await settle(docs.CrmAppWhatsappContactsDocument, { sort_by: 'phone' });
    await press('wa-users-tools-open');
    await press('wa-users-tools-download-all-csv');
    expect(lastInput(docs.CrmAppWhatsappContactsDocument)).toMatchObject({
      page: 1,
      page_size: 100,
      sort_by: 'phone',
      filters: [],
    });
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-wa-contacts-all.csv');
    const [header, ravi, nobody] = (text ?? '').split('\r\n');
    expect(header).toMatch(/Name,Phone,Country,Groups,Communities,Account,Already a lead/);
    // A number never reads as a formula in a spreadsheet.
    expect(ravi).toMatch(
      /^Ravi Kumar,'\+919000000001,India,"Bandra Brunch Club, g2@g.us, Runners"/,
    );
    expect(nobody).toMatch(/^,Number hidden by WhatsApp,—,,,—,false,false,0,0,0,/);
  });

  it('clears every filter from the sheet', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-filters-open');
    fireEvent.press(screen.getByTestId('wa-filter-named'));
    await press('wa-filters-apply');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      filters: [{ field: 'has_name', op: 'is_true' }],
    });
    await press('wa-filters-open');
    expect(screen.getByTestId('wa-filter-named')).toBeChecked();
    await press('wa-filters-clear');
    expect(screen.queryByTestId('wa-filters')).toBeNull();
    await settle(docs.CrmAppWhatsappContactsDocument, { filters: [] });
    expect(screen.getByText('No quick filter is on.')).toBeOnTheScreen();
  });

  it('still names the group it shows when the names cannot be read, and lets it go', async () => {
    answers.set(docs.CrmAppWhatsappContactFacetsDocument, () => {
      throw new Error('facets down');
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-groups');
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    await press('wa-group-g1-open');
    await settle(docs.CrmAppWhatsappContactsDocument, { group_jid: 'g1@g.us' });
    await press('wa-filters-open');
    expect(screen.getByTestId('wa-filter-group-picked-g1@g.us')).toHaveTextContent(
      /^Bandra Brunch Club/,
    );
    // A group cannot be made up by typing one.
    fireEvent.changeText(screen.getByTestId('wa-filter-group-input'), 'Runners');
    fireEvent(screen.getByTestId('wa-filter-group-input'), 'blur');
    expect(screen.queryByTestId('wa-filter-group-picked-Runners')).toBeNull();
    fireEvent.press(screen.getByTestId('wa-filter-group-picked-g1@g.us'));
    expect(screen.queryByTestId('wa-filter-group-picked-g1@g.us')).toBeNull();
    await press('wa-filters-apply');
    await settle(docs.CrmAppWhatsappContactsDocument, { group_jid: null });
  });

  it('keeps the filters that work when the group names cannot be read, and drops a removed one', async () => {
    answers.set(docs.CrmAppWhatsappContactFacetsDocument, () => {
      throw new Error('facets down');
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-filters-open');
    expect(await screen.findByTestId('wa-filters-failed')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-filter-notLead'));
    fireEvent.press(screen.getByTestId('wa-filter-notLead'));
    fireEvent.press(screen.getByTestId('wa-filter-business'));
    await press('wa-filters-apply');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      filters: [{ field: 'is_business', op: 'is_true' }],
    });
  });

  it('searches on the server and reads the next page at the end', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    fireEvent.changeText(screen.getByTestId('wa-users-search'), '  pune ');
    await settle(docs.CrmAppWhatsappContactsDocument, { search: 'pune', page: 1 });
    await act(async () => fireEvent(screen.getByTestId('wa-browser-list'), 'onEndReached'));
    await settle(docs.CrmAppWhatsappContactsDocument, { search: 'pune', page: 2 });
  });

  it('adds the ticked people to leads with a tag and a list, and says what happened', async () => {
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => ({
      waAddContactsToLeads: {
        added: 1,
        already_leads: 1,
        skipped_hidden: 2,
        skipped_invalid: 0,
      },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(screen.getByTestId('wa-users-bar-status')).toHaveTextContent(
      'Tick people to add them to leads.',
    );
    await press('wa-contact-u1-tick');
    await press('wa-contact-u2-tick');
    expect(screen.getByTestId('wa-users-bar-status')).toHaveTextContent('2 selected');
    await press('wa-contact-u2-tick');
    expect(screen.getByTestId('wa-contact-u1-tick')).toBeChecked();
    await press('wa-users-bar-add');
    expect(await screen.findByText('Add 1 person to leads')).toBeOnTheScreen();
    // Only lists leads are put in by hand are offered.
    expect(await screen.findByTestId('wa-add-list-l1')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-add-list-l2')).toBeNull();
    fireEvent.changeText(screen.getByTestId('wa-add-tags-input'), ' foodie ');
    fireEvent.press(screen.getByTestId('wa-add-tags-add'));
    fireEvent.press(screen.getByTestId('wa-add-list-l1'));
    await press('wa-add-submit');
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1]).toEqual({
      input: { selection: { ids: ['u1'] }, tags: ['foodie'], list_id: 'l1' },
    });
    expect(await screen.findByText('1 new lead')).toBeOnTheScreen();
    expect(screen.getByText('1 was already a lead')).toBeOnTheScreen();
    expect(screen.getByText('2 left out: numbers hidden by WhatsApp')).toBeOnTheScreen();
    expect(screen.queryByText(/not valid/)).toBeNull();
    await press('wa-add-open-leads');
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeads');
  });

  it('adds everyone who matches, with the filters they were counted with', async () => {
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => ({
      waAddContactsToLeads: { added: 0, already_leads: 40, skipped_hidden: 0, skipped_invalid: 0 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-users-bar-all');
    expect(screen.getByTestId('wa-users-bar-status')).toHaveTextContent('All 40 matching selected');
    expect(screen.getByTestId('wa-contact-u2-tick')).toBeChecked();
    await press('wa-users-bar-add');
    await press('wa-add-submit');
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1].input.selection).toEqual({
      all_matching: true,
      query: { search: null, filters: [], group_jid: null, community_jid: null },
    });
    expect(await screen.findByText('Nobody new was added.')).toBeOnTheScreen();
    await press('wa-add-sheet-close');
    // Adding starts the choice over; ticking one is a choice of its own.
    expect(screen.getByTestId('wa-contact-u2-tick')).not.toBeChecked();
    await press('wa-users-bar-all');
    await press('wa-contact-u1-tick');
    expect(screen.getByTestId('wa-users-bar-status')).toHaveTextContent('1 selected');
    await press('wa-users-bar-clear');
    expect(screen.getByTestId('wa-contact-u1-tick')).not.toBeChecked();
  });

  it('keeps each tag once, and as they are while the people are being added', async () => {
    let answer: (value: unknown) => void = () => undefined;
    answers.set(
      docs.CrmAppWhatsappAddToLeadsDocument,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-contact-u1-tick');
    await press('wa-users-bar-add');
    const tags = await screen.findByTestId('wa-add-tags-input');
    fireEvent.changeText(tags, 'foodie');
    fireEvent(tags, 'submitEditing');
    fireEvent.changeText(tags, ' foodie ');
    fireEvent(tags, 'submitEditing');
    // Whatever its letter case.
    fireEvent.changeText(tags, 'FOODIE');
    fireEvent(tags, 'submitEditing');
    expect(screen.getAllByText('foodie')).toHaveLength(1);
    expect(screen.queryByText('FOODIE')).toBeNull();
    expect(screen.getByTestId('wa-add-tags-input')).toHaveProp('value', '');
    // Leaving an empty box adds nothing.
    fireEvent(tags, 'blur');
    expect(screen.getAllByTestId(/^wa-add-tags-picked-/)).toHaveLength(1);
    await press('wa-add-submit');
    expect(screen.getByTestId('wa-add-tags')).toHaveStyle({ opacity: 0.5 });
    fireEvent.press(screen.getByTestId('wa-add-tags-picked-foodie'));
    expect(screen.getByTestId('wa-add-tags-picked-foodie')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1].input.tags).toEqual(['foodie']);
    await act(async () =>
      answer({
        waAddContactsToLeads: { added: 1, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 },
      }),
    );
    expect(await screen.findByText('1 new lead')).toBeOnTheScreen();
  });

  it('refuses a tag that is too long, and keeps the sheet with the server’s reason', async () => {
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => {
      throw new Error('The list was deleted');
    });
    answers.set(ops.CrmAppWaLeadListsDocument, () => {
      throw new Error('lists down');
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-contact-u1-tick');
    await press('wa-users-bar-add');
    expect(await screen.findByTestId('wa-add-lists-failed')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-add-tags-input'), 'x'.repeat(41));
    fireEvent(screen.getByTestId('wa-add-tags-input'), 'blur');
    await press('wa-add-submit');
    expect(await screen.findByText('A tag takes up to 40 characters.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)).toHaveLength(0);
    fireEvent.press(screen.getByTestId(`wa-add-tags-picked-${'x'.repeat(41)}`));
    await press('wa-add-submit');
    expect(await screen.findByTestId('wa-add-error')).toHaveTextContent('The list was deleted');
  });
});

describe('WhatsApp Lead Generator — groups and communities', () => {
  it('opens a community’s groups, and a group’s people', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-communities');
    expect(
      await screen.findByText(
        'Groups: 4 · Members: 120 · Account: Duncit Sales (+919812345678)',
        {},
        { timeout: 3000 },
      ),
    ).toBeOnTheScreen();
    await press('wa-community-c1');
    await settle(docs.CrmAppWhatsappGroupsDocument, { community_jid: 'c1@g.us' });
    expect(await screen.findAllByText('Community: Mumbai Foodies')).toHaveLength(2);
    expect(screen.getByText('Members: 40')).toBeOnTheScreen();
    expect(screen.getByText('Account: Duncit Sales (+919812345678)')).toBeOnTheScreen();
    expect(screen.getByText('City (AI): Mumbai')).toBeOnTheScreen();
    expect(screen.getByText('Tags (AI): food, brunch')).toBeOnTheScreen();
    expect(screen.queryByText(/Area \(AI\)/)).toBeNull();
    await press('wa-group-g1-open');
    await settle(docs.CrmAppWhatsappContactsDocument, { group_jid: 'g1@g.us' });
    expect(screen.getByText('1 filter on: Group: Bandra Brunch Club')).toBeOnTheScreen();

    await press('wa-tab-groups');
    await press('wa-community-chip');
    await settle(docs.CrmAppWhatsappGroupsDocument, { community_jid: null });
  });

  it('sorts and filters the groups, within the community shown', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-communities');
    await screen.findByTestId('wa-community-c1', {}, { timeout: 3000 });
    await press('wa-community-c1');
    await settle(docs.CrmAppWhatsappGroupsDocument, { community_jid: 'c1@g.us', filters: [] });
    await press('wa-groups-sort');
    expect(screen.queryByTestId('wa-groups-sort-sheet-ai_area')).toBeNull();
    await press('wa-groups-sort-sheet-synced_at');
    await settle(docs.CrmAppWhatsappGroupsDocument, { sort_by: 'synced_at', sort_dir: 'desc' });
    await press('wa-groups-filters');
    // Shown and sorted by, but the server does not filter by it.
    expect(screen.queryByTestId('wa-groups-filter-synced_at-from')).toBeNull();
    fireEvent.changeText(screen.getByTestId('wa-groups-filter-ai_area-value'), 'Bandra');
    await press('wa-groups-filter-is_admin-false');
    await press('wa-groups-filter-members_count-op-between');
    fireEvent.changeText(screen.getByTestId('wa-groups-filter-members_count-value-to'), '200');
    await press('wa-groups-filter-apply');
    await settle(docs.CrmAppWhatsappGroupsDocument, {
      community_jid: 'c1@g.us',
      sort_by: 'synced_at',
      filters: [
        { field: 'members_count', op: 'lte', value: '200' },
        { field: 'ai_area', op: 'contains', value: 'Bandra' },
        { field: 'is_admin', op: 'is_false' },
      ],
    });
    expect(screen.getByTestId('wa-groups-active-is_admin')).toHaveTextContent(/^You are admin: No/);
    await press('wa-groups-active-clear');
    await settle(docs.CrmAppWhatsappGroupsDocument, { filters: [] });
    await press('wa-groups-tools-open');
    await press('wa-groups-tools-download-loaded-csv');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-wa-groups-loaded.csv');
    expect(text).toContain(
      'Bandra Brunch Club,Mumbai Foodies,Duncit Sales (+919812345678),40,31,Mumbai,—,—,—,"food, brunch",Yes,Yes,—,—',
    );
  });

  it('sorts and filters the communities', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-communities');
    await screen.findByTestId('wa-community-c1', {}, { timeout: 3000 });
    await press('wa-communities-sort');
    await press('wa-communities-sort-sheet-members_count');
    await settle(docs.CrmAppWhatsappCommunitiesDocument, {
      sort_by: 'members_count',
      sort_dir: 'desc',
    });
    await press('wa-communities-filters');
    await press('wa-communities-filter-groups_count-op-ne');
    fireEvent.changeText(screen.getByTestId('wa-communities-filter-groups_count-value'), '1');
    await press('wa-communities-filter-apply');
    await settle(docs.CrmAppWhatsappCommunitiesDocument, {
      filters: [{ field: 'groups_count', op: 'ne', value: '1' }],
    });
    await press('wa-communities-filters');
    await press('wa-communities-filter-clear-all');
    await settle(docs.CrmAppWhatsappCommunitiesDocument, { filters: [] });
    await press('wa-communities-tools-open');
    await press('wa-communities-tools-download-loaded-csv');
    const [, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(text).toContain('Mumbai Foodies,4,120,Duncit Sales (+919812345678)');
  });

  it('reads a group’s members again, and says why when it cannot', async () => {
    answers.set(docs.CrmAppWhatsappSyncMembersDocument, () => ({ waSyncGroupMembers: 41 }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-groups');
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    await press('wa-group-g1-refresh');
    expect(callsTo(docs.CrmAppWhatsappSyncMembersDocument)[0]?.[1]).toEqual({
      group_jid: 'g1@g.us',
    });
    expect(await screen.findByText('41 members read')).toBeOnTheScreen();
    answers.set(docs.CrmAppWhatsappSyncMembersDocument, () => {
      throw new Error('Not in this group any more');
    });
    await press('wa-group-g1-refresh');
    expect(await screen.findByTestId('wa-groups-error')).toHaveTextContent(
      /Not in this group any more/,
    );
    await press('wa-groups-error-close');
    expect(screen.queryByTestId('wa-groups-error')).toBeNull();
  });

  it('shows when a group was made and read, and that its members are being read now', async () => {
    let answer: (value: unknown) => void = () => undefined;
    answers.set(
      docs.CrmAppWhatsappSyncMembersDocument,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const quiet = {
      ...GROUP,
      name: '',
      is_announce: false,
      is_admin: false,
      group_created_at: '2026-01-05T10:00:00.000Z',
      synced_at: '2026-11-20T10:00:00.000Z',
    };
    answers.set(docs.CrmAppWhatsappGroupsDocument, () => ({
      waGroups: { total: 1, items: [quiet] },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-groups');
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    expect(screen.getByText('—')).toBeOnTheScreen();
    expect(screen.getByText(/^Created: .*2026/)).toBeOnTheScreen();
    expect(screen.getByText(/^Members read on: .*2026/)).toBeOnTheScreen();
    expect(screen.queryByText('Only admins post')).toBeNull();
    expect(screen.queryByText('You are admin')).toBeNull();
    await press('wa-group-g1-refresh');
    expect(screen.getByTestId('wa-group-g1-busy')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-group-g1-refresh')).toBeNull();
    await act(async () => answer({ waSyncGroupMembers: 2 }));
    expect(await screen.findByTestId('wa-group-g1-refresh')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-group-g1-busy')).toBeNull();
  });

  it('reads the communities again once hidden numbers were found from their tab', async () => {
    answers.set(docs.CrmAppWhatsappFindHiddenDocument, () => ({ waResolveHiddenNumbers: 2 }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-communities');
    expect(await screen.findByText('Mumbai Foodies', {}, { timeout: 3000 })).toBeOnTheScreen();
    const people = callsTo(docs.CrmAppWhatsappContactsDocument).length;
    answers.set(docs.CrmAppWhatsappCommunitiesDocument, () => ({
      waCommunities: { total: 1, items: [{ ...COMMUNITY, name: '' }] },
    }));
    await press('wa-extract-more');
    await press('wa-extract-sheet-hidden');
    expect(await screen.findByText('2 hidden numbers found')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappCommunitiesDocument)).toHaveLength(2);
    // Only the list on screen is read again; one without a name shows a dash.
    expect(callsTo(docs.CrmAppWhatsappContactsDocument)).toHaveLength(people);
    expect(screen.getByTestId('wa-community-c1')).toHaveTextContent(/^—/);
    expect(screen.queryByText('Mumbai Foodies')).toBeNull();
  });

  it('tags the groups with AI, follows the job, and stops it', async () => {
    const job = (status: string, o: Record<string, unknown> = {}) => ({
      id: 'j1',
      mode: 'GROUPS',
      status,
      total: 10,
      processed: 4,
      tagged: 3,
      error: null,
      ...o,
    });
    let current: ReturnType<typeof job> | null = null;
    answers.set(ops.CrmAppWaAiJobDocument, () => ({ waAiJob: current }));
    answers.set(ops.CrmAppWaStartAiTaggingDocument, () => {
      current = job('RUNNING');
      return { waStartAiTagging: current };
    });
    answers.set(ops.CrmAppWaCancelAiTaggingDocument, () => {
      current = job('CANCELLED');
      return { waCancelAiTagging: current };
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-groups');
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    await press('wa-groups-tag');
    expect(callsTo(ops.CrmAppWaStartAiTaggingDocument)[0]?.[1]).toEqual({
      input: { mode: 'GROUPS' },
    });
    expect(await screen.findByText('AI is reading group names')).toBeOnTheScreen();
    expect(screen.getByText('4 of 10 read, 3 tagged')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-groups-tag')).toBeDisabled();
    await press('wa-ai-cancel');
    expect(await screen.findByText('AI tagging was stopped.')).toBeOnTheScreen();
    await press('wa-ai-result-close');
    expect(screen.queryByTestId('wa-ai-result')).toBeNull();
  });

  it('says when nothing was extracted yet', async () => {
    answers.set(docs.CrmAppWhatsappGroupsDocument, () => ({ waGroups: { total: 0, items: [] } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-groups');
    expect(
      await screen.findByText(
        'No groups here. Extract contacts and groups first.',
        {},
        { timeout: 3000 },
      ),
    ).toBeOnTheScreen();
  });
});

describe('WhatsApp Lead Generator — one account’s data', () => {
  beforeEach(() => {
    accounts = [SALES, PUNE];
    answers.set(docs.CrmAppWhatsappContactFacetsDocument, () => ({
      waContactFacets: {
        accounts: [
          { value: '919812345678', label: '+919812345678', count: 40 },
          { value: '919800000009', label: '+919800000009', count: 7 },
        ],
        groups: [{ value: 'g3@g.us', label: 'Runners', count: 3 }],
        communities: [],
      },
    }));
  });
  const pick = async (phone: string) => {
    await press('wa-account-filter');
    await press(`wa-account-filter-${phone}`);
  };

  it('offers every account, also one logged out since, with how many people each knows', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(screen.getByTestId('wa-account-filter')).toHaveProp(
      'aria-label',
      'Account: All accounts',
    );
    await press('wa-account-filter');
    expect(screen.getByText('Duncit Sales (+919812345678) (40)')).toBeOnTheScreen();
    // Linked, with nothing extracted from it yet.
    expect(screen.getByTestId('wa-account-filter-919800000002')).toHaveProp(
      'aria-label',
      'Duncit Pune (+919800000002)',
    );
    expect(screen.getByText('+919800000009 (7)')).toBeOnTheScreen();
  });

  it('limits people, groups, communities and the pickers to the chosen account', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(callsTo(docs.CrmAppWhatsappContactsDocument)[0]?.[1].input).not.toHaveProperty(
      'account',
    );
    expect(callsTo(docs.CrmAppWhatsappContactFacetsDocument)[0]?.[1]).toEqual({ account: null });
    await pick('919800000002');
    await settle(docs.CrmAppWhatsappContactsDocument, { page: 1, account: '919800000002' });
    expect(callsTo(docs.CrmAppWhatsappContactFacetsDocument).at(-1)?.[1]).toEqual({
      account: '919800000002',
    });
    expect(screen.getByTestId('wa-account-filter')).toHaveProp(
      'aria-label',
      'Account: Duncit Pune (+919800000002)',
    );
    await press('wa-tab-groups');
    await settle(docs.CrmAppWhatsappGroupsDocument, { account: '919800000002' });
    await press('wa-tab-communities');
    await settle(docs.CrmAppWhatsappCommunitiesDocument, { account: '919800000002' });
    await pick('');
    await settle(docs.CrmAppWhatsappCommunitiesDocument, { account: null });
  });

  it('drops the group, community and quick filters of the account shown before', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-tab-communities');
    await screen.findByTestId('wa-community-c1', {}, { timeout: 3000 });
    await press('wa-community-c1');
    await settle(docs.CrmAppWhatsappGroupsDocument, { community_jid: 'c1@g.us' });
    await screen.findByTestId('wa-group-g1', {}, { timeout: 3000 });
    await press('wa-group-g1-open');
    await settle(docs.CrmAppWhatsappContactsDocument, { group_jid: 'g1@g.us' });
    expect(screen.getByText('1 filter on: Group: Bandra Brunch Club')).toBeOnTheScreen();
    await pick('919812345678');
    await settle(docs.CrmAppWhatsappContactsDocument, {
      group_jid: null,
      account: '919812345678',
    });
    expect(screen.getByText('No quick filter is on.')).toBeOnTheScreen();
    await press('wa-tab-groups');
    await settle(docs.CrmAppWhatsappGroupsDocument, {
      community_jid: null,
      account: '919812345678',
    });
    expect(screen.queryByTestId('wa-community-chip')).toBeNull();
  });

  it('adds everyone of the chosen account, and forgets the choice when another is shown', async () => {
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => ({
      waAddContactsToLeads: { added: 40, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-users-bar-all');
    await pick('919800000002');
    expect(screen.getByTestId('wa-contact-u1-tick')).not.toBeChecked();
    await settle(docs.CrmAppWhatsappContactsDocument, { account: '919800000002' });
    await press('wa-users-bar-all');
    await press('wa-users-bar-add');
    await press('wa-add-submit');
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1].input.selection).toEqual({
      all_matching: true,
      query: {
        search: null,
        filters: [],
        group_jid: null,
        community_jid: null,
        account: '919800000002',
      },
    });
  });

  it('extracts only the chosen account, or every connected one when none is chosen', async () => {
    answers.set(docs.CrmAppWhatsappStartExtractionDocument, () => ({
      waStartExtraction: { id: 'job-1' },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    await press('wa-extract');
    await pick('919800000002');
    await press('wa-extract');
    await press('wa-extract-more');
    await press('wa-extract-sheet-messages');
    expect(
      callsTo(docs.CrmAppWhatsappStartExtractionDocument).map(([, vars]) => vars.input),
    ).toEqual([
      { read_messages: false },
      { read_messages: false, account_id: 'acc2' },
      { read_messages: true, account_id: 'acc2' },
    ]);
  });

  it('turns Extract off for an account that is not connected, while another one is', async () => {
    accounts = [SALES, { ...PUNE, status: 'DISCONNECTED', connected_at: null }];
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(screen.getByTestId('wa-extract')).toBeEnabled();
    await pick('919800000002');
    expect(screen.getByText('This account is not connected.')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-extract')).toBeDisabled();
    expect(screen.getByTestId('wa-extract-more')).toBeDisabled();
    // The other account is connected, so this is not the cached view.
    expect(screen.queryByTestId('wa-cached')).toBeNull();
    await pick('919800000009');
    expect(screen.getByTestId('wa-extract')).toBeDisabled();
  });

  it('names the accounts of a row, the logged out one by its number', async () => {
    answers.set(docs.CrmAppWhatsappContactsDocument, () => ({
      waContacts: {
        total: 1,
        items: [contact({ accounts: ['919812345678', '919800000002', '919800000009'] })],
      },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(
      await screen.findByText(
        'Account: Duncit Sales (+919812345678), Duncit Pune (+919800000002), +919800000009',
        {},
        { timeout: 3000 },
      ),
    ).toBeOnTheScreen();
  });

  it('shows no account filter, and nothing about accounts, where none has a number', async () => {
    accounts = [waAccount({ phone: null, name: null })];
    answers.set(docs.CrmAppWhatsappContactFacetsDocument, () => ({
      waContactFacets: { accounts: [], groups: [], communities: [] },
    }));
    answers.set(docs.CrmAppWhatsappCommunitiesDocument, () => ({
      waCommunities: { total: 1, items: [{ ...COMMUNITY, accounts: [] }] },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    expect(screen.queryByTestId('wa-account-filter')).toBeNull();
    await press('wa-tab-communities');
    expect(
      await screen.findByText('Groups: 4 · Members: 120', {}, { timeout: 3000 }),
    ).toBeOnTheScreen();
  });

  it('reads the names for the pickers again once hidden numbers were found', async () => {
    answers.set(docs.CrmAppWhatsappFindHiddenDocument, () => ({ waResolveHiddenNumbers: 2 }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText('Ravi Kumar', {}, { timeout: 3000 });
    const before = callsTo(docs.CrmAppWhatsappContactFacetsDocument).length;
    await press('wa-extract-more');
    await press('wa-extract-sheet-hidden');
    expect(await screen.findByText('2 hidden numbers found')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappContactFacetsDocument)).toHaveLength(before + 1);
  });
});

describe('WhatsApp Lead Generator — not connected', () => {
  beforeEach(() => {
    accounts = [waAccount({ status: 'DISCONNECTED', connected_at: null })];
  });

  it('shows the contacts of the last extraction, with Extract off', async () => {
    answers.set(CrmAppUserLeadStatsDocument, () => ({
      waLeadStats: { total_leads: 0, total_communities: 0, total_groups: 1, total_contacts: 2 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-cached')).toBeOnTheScreen();
    expect(await screen.findByText('Ravi Kumar', {}, { timeout: 3000 })).toBeOnTheScreen();
    expect(screen.getByTestId('wa-extract')).toBeDisabled();
    expect(screen.getByTestId('wa-extract-more')).toBeDisabled();
  });

  it('asks to connect first when there is nothing to show', async () => {
    answers.set(CrmAppUserLeadStatsDocument, () => ({
      waLeadStats: { total_leads: 5, total_communities: 0, total_groups: 0, total_contacts: 0 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-connect-hint')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-browser-list')).toBeNull();
  });
});
