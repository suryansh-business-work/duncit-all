import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';

import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import type { Lead } from '@/features/leads/useLead';
import type { LeadKind } from '@/features/leads/leadKinds';
import * as docs from '@/graphql/strategicNearby';
import { gqlRequest } from '@/services/graphql.client';
import {
  centre,
  centres,
  nearbyMap,
  nearbyServer,
  neverMade,
  pdf,
  shortlist,
} from '@/test-nearby-fixture';
import type { Answer, Answers } from '@/test-strategic-fixture';
import { renderWithTheme } from '@/test-utils';
import { leadPaneFor, leadTabLabel, leadTabsFor } from '../lead/leadTabs';
import { NearbyTab } from '../lead/tabs/NearbyTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/features/leads-list/readFileBase64', () => ({ readFileBase64: jest.fn() }));
const mockOpenURL = jest.fn().mockResolvedValue(true);
jest.mock('react-native/Libraries/Linking/Linking', () => ({
  __esModule: true,
  default: { openURL: (url: string) => mockOpenURL(url) },
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ push: jest.fn(), navigate: jest.fn() }),
}));

/** Lead › Nearby: the address, the radius, the update, PDFs and shortlists, as the CRM portal's tab has them. */

const request = gqlRequest as jest.Mock;
const LEAD = { id: 'lead-1', name: 'Asha Pottery', contacts: [] } as unknown as Lead;
const serve = (over?: Answers) => request.mockImplementation(nearbyServer(over));
const callsTo = (doc: unknown) =>
  request.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);
const made = (map: ReturnType<typeof nearbyMap>): Answers[number] => [
  docs.CrmAppNearbyForLeadDocument,
  () => ({ strategicNearbyForLead: map }),
];

const settle = (ms = 800) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const type = (testID: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(testID), text);
const says = (testID: string, text: string) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const open = async (kind: LeadKind = 'HOST_LEAD') => {
  renderWithTheme(<NearbyTab kind={kind} id="lead-1" lead={LEAD} onChanged={jest.fn()} />);
  await settle();
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('where the tab is', () => {
  it('follows Quality on every kind of lead', () => {
    const kinds = ['HOST_LEAD', 'VENUE_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD'];
    for (const kind of kinds as LeadKind[]) {
      const tabs = leadTabsFor(kind);
      expect(tabs[tabs.indexOf('quality') + 1]).toBe('nearby');
      expect(leadPaneFor(kind, 'nearby')).toBe(NearbyTab);
    }
    expect(leadTabLabel('nearby', (key) => key, LEAD)).toBe('strategic.nearby.tab');
  });
});

describe('opening it', () => {
  it('reads this lead’s list and searches for nothing', async () => {
    await open('CREATOR_LEAD');
    expect(callsTo(docs.CrmAppNearbyForLeadDocument)).toEqual([
      { lead_type: 'CREATOR_LEAD', lead_id: 'lead-1' },
    ]);
    expect(callsTo(docs.CrmAppNearbyCentresDocument)).toEqual([]);
    expect(callsTo(docs.CrmAppFindNearbyDocument)).toEqual([]);
    const about = within(screen.getByTestId('nearby-summary'));
    expect(about.getByText('Asha Pottery')).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-centre')).toHaveTextContent(
      'Measured from: 4 Bungalows Cafe, 4 Link Road, Andheri West, Mumbai (Past event venue, 3 pods)',
    );
    expect(
      about.getByText('2 within 5 km. Hosts 0, venues 1, creators 1, communities 0'),
    ).toBeOnTheScreen();
    expect(about.getByText('1 lead is being worked on')).toBeOnTheScreen();
    expect(about.getByText(/^Updated .+ by Ravi$/)).toBeOnTheScreen();
    expect(about.getByText(/^Next automatic update /)).toBeOnTheScreen();
    await press('nearby-home');
    expect(mockOpenURL).toHaveBeenCalledWith('https://onboarding.example/nearby/anchor-1');
  });

  it('says when a list is cut off, and leaves out what is not so', async () => {
    const quiet = { truncated: true, in_progress: 0, next_refresh_at: null };
    serve([made(nearbyMap({ ...quiet, centre: centre({ label: '' }) }))]);
    await open();
    expect(screen.getByText(/These are the nearest\.$/)).toBeOnTheScreen();
    expect(screen.queryByText(/being worked on$/)).toBeNull();
    expect(screen.queryByText(/^Next automatic update/)).toBeNull();
    expect(screen.getByTestId('nearby-centre')).toHaveTextContent(
      /^Measured from: 4 Link Road, Andheri West, Mumbai/,
    );
  });

  it('says what went wrong, and reads it again', async () => {
    let down = true;
    const answer: Answer = () => {
      if (down) throw new Error('The network is off.');
      return { strategicNearbyForLead: nearbyMap() };
    };
    serve([[docs.CrmAppNearbyForLeadDocument, answer]]);
    await open();
    expect(screen.getByText('The network is off.')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(screen.getByTestId('nearby')).toBeOnTheScreen();
  });

  it('lets somebody who may only read look, and nothing else', async () => {
    serve([made(nearbyMap({ can_manage: false }))]);
    await open();
    for (const id of ['nearby-change', 'nearby-refresh', 'nearby-import', 'strategic-export'])
      expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByTestId('nearby-matches')).toBeOnTheScreen();
    await press('nearby-shortlists');
    expect(screen.getByTestId('shortlist-s1')).toBeOnTheScreen();
    expect(screen.queryByTestId('shortlist-remove-s1')).toBeNull();
  });

  it('tells a reader there is no list yet instead of offering the search', async () => {
    serve([made(neverMade({ can_manage: false }))]);
    await open();
    expect(screen.getByText('No list has been made for this one yet.')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-find')).toBeNull();
    expect(screen.queryByTestId('nearby-matches')).toBeNull();
  });
});

describe('finding who is near', () => {
  const found = (map: ReturnType<typeof nearbyMap>): Answers[number] => [
    docs.CrmAppFindNearbyDocument,
    () => ({ findStrategicNearby: map }),
  ];
  const sent = () => callsTo(docs.CrmAppFindNearbyDocument).at(-1)?.input;
  const chosen = () =>
    screen
      .getAllByRole('radio', { checked: true })
      .map((radio) => String(radio.props.testID))
      .filter((id) => id.startsWith('nearby-centre-'));

  it('offers every address under its source, one choice in all, and searches around it', async () => {
    serve([made(neverMade()), found(nearbyMap({ total: 2 }))]);
    await open();
    expect(screen.getByText(/^Pick an address and a radius/)).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-change')).toBeNull();
    expect(screen.queryByTestId('find-nearby-cancel')).toBeNull();
    const form = within(screen.getByTestId('find-nearby-form'));
    for (const title of ['Onboarding address', 'Past event venues', 'From Instagram'])
      expect(form.getByText(title)).toBeOnTheScreen();
    expect(form.getByText('Private address, Mumbai')).toBeOnTheScreen();
    expect(form.getByText('Area only, so distances are approximate')).toBeOnTheScreen();
    fireEvent.press(form.getByText('Open post'));
    expect(mockOpenURL).toHaveBeenCalledWith('https://instagram.example/p/abc');

    expect(chosen()).toEqual(['nearby-centre-home-1']);
    await press('nearby-centre-post-1');
    expect(chosen()).toEqual(['nearby-centre-post-1']);
    await press('nearby-radius-10');
    await press('nearby-type-COMMUNITY');
    await press('nearby-type-HOST');
    await press('nearby-type-HOST');
    await press('find-nearby');
    expect(sent()).toEqual({
      anchor_id: 'anchor-1',
      centre_key: 'post-1',
      radius_km: 10,
      types: ['HOST', 'VENUE', 'CREATOR'],
      category_ids: [],
    });
    says('nearby-notice', '2 matches found.');
    expect(screen.queryByTestId('nearby-find')).toBeNull();
    expect(screen.getByTestId('nearby-matches')).toBeOnTheScreen();
  });

  it('takes a radius with a decimal, and refuses one out of range or nobody to look for', async () => {
    serve([found(nearbyMap({ radius_km: 7.5 }))]);
    await open();
    await press('nearby-change');
    expect(chosen()).toEqual(['nearby-centre-event-1']);
    type('nearby-radius', '0');
    for (const kind of ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'])
      await press(`nearby-type-${kind}`);
    await press('find-nearby');
    expect(sent()).toBeUndefined();
    const problems = within(screen.getByTestId('find-nearby-form')).getAllByRole('alert');
    expect(problems.length).toBeGreaterThanOrEqual(2);

    await press('nearby-type-VENUE');
    type('nearby-radius', '7.');
    expect(screen.getByTestId('nearby-radius').props.value).toBe('7.');
    type('nearby-radius', '7.5');
    await press('find-nearby');
    expect(sent()).toMatchObject({ centre_key: 'event-1', radius_km: 7.5, types: ['VENUE'] });
  });

  it('says the location must be verified when the address cannot be placed', async () => {
    serve([
      made(neverMade()),
      found(neverMade({ status: 'UNRESOLVED', centre: centre({ lat: null, lng: null }) })),
    ]);
    await open();
    await press('find-nearby');
    says('nearby-notice', 'Location verification required');
    says('nearby-unverified', 'Location verification required');
    expect(screen.getByTestId('nearby-find')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-matches')).toBeNull();
    await press('nearby-change');
    expect(screen.queryByTestId('nearby-find')).toBeNull();
  });

  it('goes back to the list unchanged, and says why a search was refused', async () => {
    await open();
    await press('nearby-change');
    await press('find-nearby');
    says('nearby-find-notice', 'unexpected operation');
    await press('find-nearby-cancel');
    expect(screen.queryByTestId('nearby-find')).toBeNull();
    expect(screen.getByTestId('nearby-matches')).toBeOnTheScreen();
  });

  it('reads Instagram again and offers what it found', async () => {
    const before = centres({ options: [centre()] });
    const answer: Answer = ({ refresh }) => ({
      strategicNearbyCentres: refresh ? centres() : before,
    });
    serve([[docs.CrmAppNearbyCentresDocument, answer]]);
    await open();
    await press('nearby-change');
    expect(screen.getByTestId('nearby-instagram-note')).toHaveTextContent(
      'No address was found on @asha.',
    );
    expect(screen.queryByTestId('nearby-centre-post-1')).toBeNull();
    await press('nearby-instagram-again');
    expect(callsTo(docs.CrmAppNearbyCentresDocument).at(-1)).toEqual({
      anchor_id: 'anchor-1',
      refresh: true,
    });
    expect(screen.getByTestId('nearby-centre-post-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-instagram-note')).toBeNull();
  });

  it('without any address says what to do, and cannot search', async () => {
    const nowhere = centres({
      options: [],
      instagram: { handle: '', status: 'NONE', message: '' },
    });
    serve([[docs.CrmAppNearbyCentresDocument, () => ({ strategicNearbyCentres: nowhere })]]);
    await open();
    await press('nearby-change');
    expect(screen.getByText(/^No address is on record yet\./)).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-instagram-note')).toHaveTextContent(
      'No Instagram account is on record.',
    );
    expect(screen.queryByTestId('nearby-instagram-again')).toBeNull();
    expect(screen.getByTestId('find-nearby')).toBeDisabled();
  });

  it('says why the addresses could not be read', async () => {
    const down: Answer = () => {
      throw new Error('No addresses.');
    };
    serve([[docs.CrmAppNearbyCentresDocument, down]]);
    await open();
    await press('nearby-change');
    expect(screen.getByText('No addresses.')).toBeOnTheScreen();
  });

  it('updates the list from the CRM, and reads its rows again', async () => {
    const fresh = nearbyMap({ refreshed_at: '2026-12-19T10:00:00.000Z', total: 3 });
    serve([[docs.CrmAppRefreshNearbyDocument, () => ({ refreshStrategicNearby: fresh })]]);
    await open();
    const before = callsTo(docs.CrmAppNearbyMatchesTableDocument).length;
    await press('nearby-refresh');
    expect(callsTo(docs.CrmAppRefreshNearbyDocument)).toEqual([{ anchor_id: 'anchor-1' }]);
    says('nearby-notice', 'List updated.');
    expect(screen.getByText(/^3 within 5 km/)).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNearbyMatchesTableDocument).length).toBeGreaterThan(before);
  });
});

describe('a PDF of people', () => {
  const picker = DocumentPicker.getDocumentAsync as jest.Mock;
  const FILE = { uri: 'file:///l.pdf', name: 'l.pdf', mimeType: 'application/pdf', size: 9 };
  const pick = (over: object = {}) =>
    picker.mockResolvedValueOnce({ canceled: false, assets: [{ ...FILE, ...over }] });
  const reads = (answer: Answer): Answers[number] => [docs.CrmAppReadNearbyPdfDocument, answer];

  beforeEach(() => {
    (readFileBase64 as jest.Mock).mockResolvedValue('JVBERi0=');
  });

  it('shows who Duncit already has in it, and puts the ticked ones on a shortlist', async () => {
    const saved: Answer = () => ({ saveStrategicNearbyShortlist: { id: 's2' } });
    serve([
      reads(() => ({ readStrategicNearbyPdf: pdf() })),
      [docs.CrmAppSaveNearbyShortlistDocument, saved],
    ]);
    await open();
    await press('nearby-import');
    pick();
    await press('nearby-pdf-choose');
    expect(callsTo(docs.CrmAppReadNearbyPdfDocument)).toEqual([
      { anchor_id: 'anchor-1', base64: 'JVBERi0=' },
    ]);
    const found = within(screen.getByTestId('nearby-pdf-found'));
    expect(found.getByText('The Taproom (Venue): 1.4 km, already in this list')).toBeOnTheScreen();
    expect(found.getByText('Far Studio (Host): 9 km, outside the radius')).toBeOnTheScreen();
    expect(found.getByText('Not in Duncit (2)')).toBeOnTheScreen();
    expect(found.getByText('+911111111111, nobody@example.test')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-pdf-shortlist')).toBeNull();

    await press('nearby-pdf-v1');
    await press('nearby-pdf-k9');
    await press('nearby-pdf-v1');
    await press('nearby-pdf-shortlist');
    expect(screen.queryByTestId('nearby-pdf')).toBeNull();
    await press('shortlist-save');
    expect(callsTo(docs.CrmAppSaveNearbyShortlistDocument)).toEqual([]);
    type('shortlist-name', 'From the fair');
    type('shortlist-note', 'Met on Sunday');
    await press('shortlist-save');
    const input = { anchor_id: 'anchor-1', name: 'From the fair', note: 'Met on Sunday' };
    expect(callsTo(docs.CrmAppSaveNearbyShortlistDocument)).toEqual([
      { input: { ...input, record_ids: ['k9'] } },
    ]);
    expect(screen.queryByTestId('nearby-shortlist-sheet')).toBeNull();
    says('nearby-notice', 'Shortlist saved.');
  });

  it('says nobody in it is known, and takes another', async () => {
    const none = pdf({ rows: [], unmatched: [], unmatched_total: 0 });
    serve([reads(() => ({ readStrategicNearbyPdf: none }))]);
    await open();
    await press('nearby-import');
    pick({ mimeType: undefined, size: undefined });
    await press('nearby-pdf-choose');
    expect(screen.getByText('Nobody in this PDF is in Duncit.')).toBeOnTheScreen();
    expect(screen.queryByText(/^Not in Duncit/)).toBeNull();
    expect(screen.getByText('Choose another PDF')).toBeOnTheScreen();
    await press('nearby-pdf-close');
    expect(screen.queryByTestId('nearby-pdf')).toBeNull();
  });

  it('sends nothing for another kind of file, one too big, or none', async () => {
    await open();
    await press('nearby-import');
    await press('nearby-pdf-choose');
    expect(screen.queryByTestId('nearby-pdf-problem')).toBeNull();
    pick({ name: 'list.xlsx', mimeType: 'application/vnd.ms-excel' });
    await press('nearby-pdf-choose');
    says('nearby-pdf-problem', 'Choose a PDF file.');
    pick({ size: 6 * 1024 * 1024 });
    await press('nearby-pdf-choose');
    says('nearby-pdf-problem', 'Choose a file under 5 MB.');
    expect(callsTo(docs.CrmAppReadNearbyPdfDocument)).toEqual([]);
  });

  it('says why it could not be read', async () => {
    await open();
    await press('nearby-import');
    pick();
    await press('nearby-pdf-choose');
    says('nearby-pdf-problem', 'unexpected operation');
  });
});

describe('shortlists', () => {
  it('lists them with who is on them, and deletes one only once confirmed', async () => {
    let lists = [shortlist(), shortlist({ id: 's2', name: 'Later', note: '', records: [] })];
    const drop: Answer = ({ id }) => {
      lists = lists.filter((list) => list.id !== id);
      return { deleteStrategicShortlist: true };
    };
    serve([
      [docs.CrmAppNearbyShortlistsDocument, () => ({ strategicNearbyShortlists: lists })],
      [docs.CrmAppDeleteNearbyShortlistDocument, drop],
    ]);
    await open();
    await press('nearby-shortlists');
    const first = within(screen.getByTestId('shortlist-s1'));
    expect(first.getByText('The Taproom (Venue)')).toBeOnTheScreen();
    expect(first.getByText('Call these first')).toBeOnTheScreen();

    await press('shortlist-remove-s1');
    await press('shortlist-drop-cancel');
    expect(callsTo(docs.CrmAppDeleteNearbyShortlistDocument)).toEqual([]);
    await press('shortlist-remove-s1');
    await press('shortlist-drop-confirm');
    expect(callsTo(docs.CrmAppDeleteNearbyShortlistDocument)).toEqual([{ id: 's1' }]);
    expect(screen.queryByTestId('shortlist-s1')).toBeNull();
    says('nearby-shortlists-notice', 'Shortlist deleted.');
    await press('shortlist-remove-s2');
    await press('shortlist-drop-confirm');
    expect(screen.queryByTestId('shortlist-s2')).toBeNull();
    await press('nearby-shortlists-sheet-close');
    expect(screen.queryByTestId('nearby-shortlists-sheet')).toBeNull();
  });

  it('keeps one the server would not delete', async () => {
    await open();
    await press('nearby-shortlists');
    await press('shortlist-remove-s1');
    await press('shortlist-drop-confirm');
    says('nearby-shortlists-notice', 'unexpected operation');
    expect(screen.getByTestId('shortlist-s1')).toBeOnTheScreen();
  });
});
