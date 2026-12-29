import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';

import type { NearbyMatch } from '@/features/nearby/nearbyTypes';
import * as docs from '@/graphql/strategicNearby';
import { gqlRequest } from '@/services/graphql.client';
import { contact, CREATOR, nearbyMap, nearbyServer, tableOf, VENUE } from '@/test-nearby-fixture';
import type { Answer, Answers } from '@/test-strategic-fixture';
import { renderWithTheme } from '@/test-utils';
import { NearbyPanel } from '../lead/tabs/nearby/NearbyPanel';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockOpenURL = jest.fn().mockResolvedValue(true);
jest.mock('react-native/Libraries/Linking/Linking', () => ({
  __esModule: true,
  default: { openURL: (url: string) => mockOpenURL(url) },
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ push: mockPush, navigate: mockNavigate }),
}));
// The call and email windows have specs of their own; here it matters whom they are opened for.
const mockAiCall = jest.fn();
jest.mock('@/screens/call/AiCallSheet', () => ({
  AiCallSheet: (props: unknown) => {
    mockAiCall(props);
    return null;
  },
}));
const mockEmail = jest.fn();
jest.mock('../lead/tabs/contacts/EmailComposeModal', () => ({
  EmailComposeModal: (props: unknown) => {
    mockEmail(props);
    return null;
  },
}));

/** Lead › Nearby: the matches as a list and on the map, and what can be done with each. */

const request = gqlRequest as jest.Mock;
const injected = jest.requireMock('react-native-webview').__injected as jest.Mock;
const serve = (over?: Answers) => request.mockImplementation(nearbyServer(over));
const callsTo = (doc: unknown) =>
  request.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);
const table = (rows: NearbyMatch[]): Answers[number] => [
  docs.CrmAppNearbyMatchesTableDocument,
  tableOf(rows),
];
const measured = (notes: string[]): Answers[number] => [
  docs.CrmAppMeasureNearbyDocument,
  () => ({ measureStrategicNearby: { notes } }),
];

const settle = (ms = 800) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const says = (testID: string, text: string) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const open = async (over: Parameters<typeof nearbyMap>[0] = {}) => {
  renderWithTheme(<NearbyPanel map={nearbyMap(over)} onMap={jest.fn()} />);
  await settle();
};
const rowAction = async (id: string, action: string) => {
  await press(`nearby-more-${id}`);
  await press(`nearby-menu-${action}`);
};
/** The list's own reads; the picked match is read on its own by its record. */
const listReads = () =>
  callsTo(docs.CrmAppNearbyMatchesTableDocument).filter(
    ({ query }) => !JSON.stringify(query).includes('record_id'),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the list', () => {
  it('is nearest first, each with its distance, its CRM status and who is on it', async () => {
    await open();
    expect(listReads().at(-1)).toMatchObject({
      anchor_id: 'anchor-1',
      query: { sort_by: 'distance_km', sort_dir: 'asc' },
    });
    const venue = within(screen.getByTestId('nearby-match-v1'));
    expect(venue.getByText('Cafe · 7 Test Street, Andheri West, Mumbai')).toBeOnTheScreen();
    expect(venue.getByText('Straight-line distance: 1.4 km')).toBeOnTheScreen();
    expect(venue.getByText('Contacted')).toBeOnTheScreen();
    expect(venue.getByText('Being worked on: Ravi')).toBeOnTheScreen();
    expect(venue.getByText('Compatibility: 64')).toBeOnTheScreen();
    const creator = within(screen.getByTestId('nearby-match-k1'));
    expect(creator.getByText('Andheri West, Mumbai')).toBeOnTheScreen();
    expect(creator.getByText('Straight-line distance: about 3 km')).toBeOnTheScreen();
    expect(creator.getByText('Not in CRM')).toBeOnTheScreen();
    expect(creator.queryByText(/worked on/)).toBeNull();
    expect(screen.queryByTestId('nearby-contact-k1')).toBeNull();
    // The map is asked for nothing until it is shown.
    expect(callsTo(docs.CrmAppNearbyMapPinsDocument)).toEqual([]);
  });

  it('reads the next page, and its own file has the table’s columns', async () => {
    const page: Answer = ({ query }) => ({
      strategicNearbyMatchesTable: { rows: [query.page === 1 ? VENUE : CREATOR], total: 2 },
    });
    serve([[docs.CrmAppNearbyMatchesTableDocument, page]]);
    await open();
    await press('nearby-load-more');
    expect(screen.getByTestId('nearby-match-k1')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-load-more')).toBeNull();

    const write = jest.requireMock('expo-file-system/legacy').writeAsStringAsync as jest.Mock;
    await press('nearby-tools-open');
    await press('nearby-tools-download-loaded-csv');
    const [header, first, second] = String(write.mock.calls[0]?.[1]).split(/\r?\n/);
    for (const title of ['Straight-line distance', 'CRM status', 'Being worked on', 'Driving'])
      expect(header).toContain(title);
    for (const cell of ['The Taproom', '1.4 km', 'Contacted', 'Yes', 'Not onboarded', '2.1 km'])
      expect(first).toContain(cell);
    for (const cell of ['Meera Makes', 'about 3 km', 'Not in CRM', 'No', 'Not measured'])
      expect(second).toContain(cell);
  });

  it('says nobody matches, and what to do about it', async () => {
    serve([table([])]);
    await open();
    expect(screen.getByText(/^Nobody here matches\./)).toBeOnTheScreen();
  });

  it('opens a lead in the app and its records in the browser; only those there are', async () => {
    await open();
    await rowAction('v1', 'crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
    await rowAction('v1', 'partner');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://onboarding.example/venues/v1');
    await rowAction('v1', 'directions');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://maps.example/v1');

    await press('nearby-more-k1');
    for (const key of ['crm', 'partner', 'directions', 'contact'])
      expect(screen.queryByTestId(`nearby-menu-${key}`)).toBeNull();
    await press('nearby-menu-cancel');
    expect(screen.queryByTestId('nearby-menu')).toBeNull();
  });

  it('offers somebody who may only read no contact, no measuring and no ticks', async () => {
    await open({ can_manage: false });
    expect(screen.queryByTestId('nearby-tick-v1')).toBeNull();
    expect(screen.queryByTestId('nearby-contact-v1')).toBeNull();
    await press('nearby-row-v1');
    expect(screen.queryByTestId('nearby-selected-contact')).toBeNull();
    expect(screen.queryByTestId('nearby-selected-measure')).toBeNull();
    expect(screen.getByTestId('nearby-selected-crm')).toBeOnTheScreen();
    await press('nearby-more-v1');
    expect(screen.queryByTestId('nearby-menu-contact')).toBeNull();
    expect(screen.queryByTestId('nearby-menu-measure')).toBeNull();
  });
});

describe('the ticked ones', () => {
  it('have their routes measured together, and the rows read again', async () => {
    serve([measured([])]);
    await open();
    const before = listReads().length;
    await press('nearby-tick-v1');
    await press('nearby-tick-k1');
    await press('nearby-measure-ticked');
    expect(callsTo(docs.CrmAppMeasureNearbyDocument)).toEqual([
      { anchor_id: 'anchor-1', record_ids: ['v1', 'k1'] },
    ]);
    says('nearby-matches-notice', 'Routes measured.');
    expect(listReads().length).toBeGreaterThan(before);
  });

  it('say what could not be measured', async () => {
    serve([measured(['No road to Meera Makes.', 'Try later.'])]);
    await open();
    await rowAction('k1', 'measure');
    expect(callsTo(docs.CrmAppMeasureNearbyDocument)).toEqual([
      { anchor_id: 'anchor-1', record_ids: ['k1'] },
    ]);
    says('nearby-matches-notice', 'No road to Meera Makes. Try later.');
  });

  it('are measured 25 at a time at most', async () => {
    const many = Array.from({ length: 26 }, (_, at) => ({
      ...CREATOR,
      id: `m${at}`,
      record_id: `r${at}`,
    }));
    serve([table(many)]);
    await open();
    for (const { record_id } of many)
      fireEvent.press(screen.getByTestId(`nearby-tick-${record_id}`));
    await settle();
    says('nearby-ticked', 'Pick up to 25 at a time to measure.');
    expect(screen.getByTestId('nearby-measure-ticked')).toBeDisabled();
    expect(screen.getByTestId('nearby-shortlist-ticked')).not.toBeDisabled();
  });

  it('go on a shortlist, and stay ticked when it could not be saved', async () => {
    const answers: Answers = [
      [docs.CrmAppSaveNearbyShortlistDocument, () => ({ saveStrategicNearbyShortlist: {} })],
    ];
    await open();
    await press('nearby-tick-v1');
    await press('nearby-shortlist-ticked');
    await press('shortlist-cancel');
    expect(screen.queryByTestId('nearby-shortlist-sheet')).toBeNull();
    const save = async () => {
      await press('nearby-shortlist-ticked');
      fireEvent.changeText(screen.getByTestId('shortlist-name'), 'Andheri first');
      await press('shortlist-save');
    };
    await save();
    says('nearby-notice', 'unexpected operation');
    expect(screen.getByTestId('nearby-ticked')).toBeOnTheScreen();
    serve(answers);
    await save();
    const input = { anchor_id: 'anchor-1', name: 'Andheri first', note: '', record_ids: ['v1'] };
    expect(callsTo(docs.CrmAppSaveNearbyShortlistDocument).at(-1)).toEqual({ input });
    says('nearby-notice', 'Shortlist saved.');
    expect(screen.queryByTestId('nearby-ticked')).toBeNull();

    await press('nearby-tick-v1');
    await press('nearby-shortlist-ticked');
    await press('nearby-shortlist-sheet-close');
    expect(screen.queryByTestId('nearby-shortlist-sheet')).toBeNull();
  });
});

describe('the picked match', () => {
  const card = () => within(screen.getByTestId('nearby-selected'));

  it('opens under its row with its distances, its CRM facts and why it scored', async () => {
    serve([measured([])]);
    await open();
    await press('nearby-row-v1');
    expect(callsTo(docs.CrmAppNearbyMatchesTableDocument).at(-1)).toEqual({
      anchor_id: 'anchor-1',
      query: {
        page: 1,
        page_size: 1,
        filters: [{ field: 'record_id', op: 'eq', value: 'v1' }],
      },
    });
    expect(card().getByText('1.4 km')).toBeOnTheScreen();
    expect(card().getByText('2.1 km, 9 min')).toBeOnTheScreen();
    expect(card().getByText('Not measured')).toBeOnTheScreen();
    expect(card().getByText('Last activity')).toBeOnTheScreen();
    expect(card().getByText('Next follow-up')).toBeOnTheScreen();
    expect(card().getByText('1 more CRM lead is the same business')).toBeOnTheScreen();
    expect(card().getByText('Fixed rules, version 3. No AI is used.')).toBeOnTheScreen();
    await press('nearby-selected-crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
    const before = callsTo(docs.CrmAppNearbyMatchesTableDocument).length;
    await press('nearby-selected-measure');
    expect(callsTo(docs.CrmAppMeasureNearbyDocument)).toEqual([
      { anchor_id: 'anchor-1', record_ids: ['v1'] },
    ]);
    expect(callsTo(docs.CrmAppNearbyMatchesTableDocument)).toHaveLength(before + 2);
    await press('nearby-selected-clear');
    expect(screen.queryByTestId('nearby-selected')).toBeNull();
    await press('nearby-row-v1');
    await press('nearby-row-v1');
    expect(screen.queryByTestId('nearby-selected')).toBeNull();
  });

  it('leaves out what is not known about a partner with no lead', async () => {
    await open();
    await press('nearby-row-k1');
    expect(card().queryByText('Last activity')).toBeNull();
    expect(card().queryByText('Next follow-up')).toBeNull();
    expect(card().queryByText(/same business/)).toBeNull();
    for (const key of ['crm', 'contact', 'partner', 'directions'])
      expect(screen.queryByTestId(`nearby-selected-${key}`)).toBeNull();
  });

  it('says when it left the circle, and why it could not be read', async () => {
    let rows: NearbyMatch[] | null = [];
    const answer: Answer = (vars) => {
      // The list is pinned to a kind; only the picked match asks for one record.
      if (!JSON.stringify(vars.query).includes('record_id')) return tableOf([VENUE])(vars);
      if (!rows) throw new Error('No answer.');
      return tableOf(rows)(vars);
    };
    serve([[docs.CrmAppNearbyMatchesTableDocument, answer]]);
    await open();
    await press('nearby-row-v1');
    expect(card().getByText('Outside the radius now.')).toBeOnTheScreen();
    rows = null;
    await press('nearby-row-v1');
    await press('nearby-row-v1');
    expect(card().getByText('No answer.')).toBeOnTheScreen();
  });
});

describe('the map', () => {
  const map = () => screen.getByTestId('strategic-map');

  it('draws the chosen address, its radius and everybody in it', async () => {
    await open();
    await press('nearby-toggle-map');
    expect(screen.queryByTestId('nearby-list')).toBeNull();
    const { html } = map().props.source;
    expect(html).toContain('"radiusKm":5');
    expect(html).toContain('The Taproom');
    expect(html).toContain('Meera Makes');
    expect(html).toContain('19.13');
    expect(screen.getByText('Search centre')).toBeOnTheScreen();
    expect(screen.getByText('Creators')).toBeOnTheScreen();
    fireEvent(map(), 'message', { nativeEvent: { data: '{"type":"press","ids":["k1"]}' } });
    await settle();
    expect(injected).toHaveBeenLastCalledWith('choose("k1");true;');
    expect(
      within(screen.getByTestId('nearby-selected')).getByText('Meera Makes'),
    ).toBeOnTheScreen();
    await press('nearby-toggle-map');
    expect(screen.getByTestId('nearby-list')).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-selected')).toBeOnTheScreen();
  });

  it('opens on the match it was asked to show, and measuring there reads its pins again', async () => {
    serve([measured([])]);
    await open();
    await rowAction('v1', 'map');
    expect(injected).toHaveBeenLastCalledWith('choose("v1");true;');
    const before = callsTo(docs.CrmAppNearbyMapPinsDocument).length;
    await press('nearby-selected-measure');
    expect(callsTo(docs.CrmAppNearbyMapPinsDocument)).toHaveLength(before + 1);
  });

  it('holds what the list’s search holds', async () => {
    await open();
    fireEvent.changeText(screen.getByTestId('nearby-controls-search'), 'tap');
    await settle();
    await press('nearby-toggle-map');
    expect(callsTo(docs.CrmAppNearbyMapPinsDocument).at(-1)).toMatchObject({
      anchor_id: 'anchor-1',
      query: { search: 'tap' },
    });
  });

  it('says why there are no pins, and reads them again', async () => {
    let down = true;
    const answer: Answer = () => {
      if (down) throw new Error('No pins.');
      return { strategicNearbyMapPins: { pins: [], total: 0 } };
    };
    serve([[docs.CrmAppNearbyMapPinsDocument, answer]]);
    await open();
    await press('nearby-toggle-map');
    expect(screen.getByText('No pins.')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(map()).toBeOnTheScreen();
  });

  it('without a placed centre says so instead of drawing somewhere', async () => {
    await open({ centre: null });
    await press('nearby-toggle-map');
    expect(screen.getByTestId('strategic-map-no-anchor')).toBeOnTheScreen();
  });
});

describe('the report', () => {
  it('is the same matches as a PDF or an Excel sheet, for the phone to share', async () => {
    await open();
    fireEvent.changeText(screen.getByTestId('nearby-controls-search'), 'tap');
    await settle();
    await press('strategic-export');
    await press('strategic-export-sheet-pdf');
    expect(callsTo(docs.CrmAppNearbyExportDocument)).toEqual([
      expect.objectContaining({
        anchor_id: 'anchor-1',
        format: 'PDF',
        query: expect.objectContaining({ search: 'tap' }),
      }),
    ]);
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      expect.stringContaining('nearby.pdf'),
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
    await press('strategic-export');
    await press('strategic-export-sheet-xlsx');
    expect(callsTo(docs.CrmAppNearbyExportDocument).at(-1)).toMatchObject({ format: 'XLSX' });
  });
});

describe('a contact', () => {
  const sheet = () => within(screen.getByTestId('nearby-contact-sheet'));

  it('is read only when asked for, and says it is written down', async () => {
    await open();
    expect(callsTo(docs.CrmAppNearbyContactDocument)).toEqual([]);
    await press('nearby-contact-v1');
    expect(callsTo(docs.CrmAppNearbyContactDocument)).toEqual([
      { anchor_id: 'anchor-1', record_id: 'v1' },
    ]);
    expect(sheet().getByText('Test Person, Owner')).toBeOnTheScreen();
    expect(sheet().getByText('Website')).toBeOnTheScreen();
    expect(sheet().queryByText('Instagram')).toBeNull();
    expect(sheet().getByText('Being worked on: Ravi')).toBeOnTheScreen();
    await press('nearby-contact-directions');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://maps.example/v1');
    await press('nearby-contact-crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
  });

  it('is copied, called and written to for its own lead', async () => {
    await open();
    await rowAction('v1', 'contact');
    await press('strategic-contact-copy-phone');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('9811000001');
    expect(screen.getByTestId('nearby-copied')).toHaveTextContent('Copied');
    jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false);
    await press('strategic-contact-copy-email');
    expect(screen.getByTestId('nearby-copied')).toHaveTextContent('Could not copy');

    await press('strategic-contact-ai-call');
    expect(mockAiCall).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lead: expect.objectContaining({ kind: 'VENUE_LEAD', leadId: 'lead-v1' }),
      }),
    );
    await press('nearby-row-v1');
    await press('nearby-selected-contact');
    await press('strategic-contact-email');
    expect(mockEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'VENUE_LEAD', id: 'lead-v1' }),
    );
    await press('nearby-selected-contact');
    await press('strategic-contact-call');
    expect(mockNavigate).toHaveBeenCalledWith(
      'Call',
      expect.objectContaining({ id: 'lead-v1', contactName: 'Test Person' }),
    );
  });

  it('of a partner with no lead can be read but not called from here', async () => {
    const bare = contact({ match: CREATOR, contacts: [], website: '', instagram_url: '' });
    serve([[docs.CrmAppNearbyContactDocument, () => ({ strategicNearbyContact: bare })]]);
    await open();
    await press('nearby-contact-v1');
    expect(screen.queryByTestId('nearby-contact-crm')).toBeNull();
    expect(screen.queryByTestId('nearby-contact-directions')).toBeNull();
    expect(sheet().queryByText('Website')).toBeNull();
    await press('nearby-contact-sheet-close');
    expect(screen.queryByTestId('nearby-contact-sheet')).toBeNull();
  });

  it('says why it could not be read', async () => {
    const down: Answer = () => {
      throw new Error('Not allowed.');
    };
    serve([[docs.CrmAppNearbyContactDocument, down]]);
    await open();
    await press('nearby-contact-v1');
    expect(sheet().getByText('Not allowed.')).toBeOnTheScreen();
  });
});
