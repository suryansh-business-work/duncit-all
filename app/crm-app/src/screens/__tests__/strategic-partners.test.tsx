import { act, fireEvent, screen, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import * as docs from '@/graphql/strategic';
import { gqlRequest } from '@/services/graphql.client';
import {
  COMMUNITY,
  contact,
  entity,
  pair,
  result,
  score,
  strategicServer,
  VENUE,
  type Answer,
  type Answers,
} from '@/test-strategic-fixture';
import { renderWithTheme } from '@/test-utils';
import { NetworkPanel } from '../lead/tabs/strategic/NetworkPanel';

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

/** Strategic Network: the partners as a list and on the map, their contacts and their scores. */

const request = gqlRequest as jest.Mock;
const injected = jest.requireMock('react-native-webview').__injected as jest.Mock;
const serve = (over?: Answers) => request.mockImplementation(strategicServer(over));
const callsTo = (doc: unknown) =>
  request.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);
const table = (rows: unknown[]): Answers[number] => [
  docs.CrmAppStrategicResultsTableDocument,
  () => ({ strategicResultsTable: { rows, total: rows.length } }),
];

const settle = (ms = 800) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const open = async () => {
  renderWithTheme(<NetworkPanel initial={entity()} />);
  await settle();
};
const rowAction = async (id: string, action: string) => {
  await press(`strategic-more-${id}`);
  await press(`strategic-result-menu-${action}`);
};
/** A message box holds this text (beside its close button). */
const says = (testID: string, text: string) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const notice = (name: string, text: string) => says(`strategic-${name}-notice`, text);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the list', () => {
  const last = () => callsTo(docs.CrmAppStrategicResultsTableDocument).at(-1);

  it('is best fit first, each partner with what is known', async () => {
    await open();
    expect(last()?.query).toMatchObject({ sort_by: 'compatibility_score', sort_dir: 'desc' });
    const venue = within(screen.getByTestId('strategic-result-v1'));
    expect(venue.getByText('Cafe · Hazratganj, Lucknow')).toBeOnTheScreen();
    expect(venue.getByText('Compatibility: 81')).toBeOnTheScreen();
    expect(venue.getByText(/Straight-line distance: 2\.1 km/)).toBeOnTheScreen();
    expect(venue.getByText(/Driving time: 3\.2 km, 12 min/)).toBeOnTheScreen();
    expect(venue.getByText(/Capacity: 10 to 40/)).toBeOnTheScreen();
    expect(venue.getByText('New in CRM')).toBeOnTheScreen();
  });

  it('says a price, a route, a score or a size is not known instead of showing zero', async () => {
    const pricing = { ...result(VENUE).pricing, per_person_price: null };
    const row = { pricing, driving: null, compatibility: null, member_count: 300 };
    serve([table([result(COMMUNITY, row)])]);
    await open();
    const card = within(screen.getByTestId('strategic-result-c1'));
    expect(card.getByText('Compatibility: Not scored')).toBeOnTheScreen();
    expect(card.getByText(/Pricing: Not known/)).toBeOnTheScreen();
    expect(card.getByText(/Driving time: Not measured/)).toBeOnTheScreen();
    expect(card.getByText(/Capacity: 300 members/)).toBeOnTheScreen();
  });

  it('keeps to the types left on, with the map; the last one stays on', async () => {
    await open();
    await press('strategic-filter-HOST');
    await press('strategic-filter-COMMUNITY');
    await press('strategic-filter-VENUE');
    const filters = [{ field: 'entity_type', op: 'in', values: ['VENUE'] }];
    expect(last()?.query).toMatchObject({ filters });
    expect(callsTo(docs.CrmAppStrategicMapNetworkDocument).at(-1)).toEqual({
      anchor_id: 'e1',
      job_id: null,
      query: { search: null, filters },
    });
    await press('strategic-filter-HOST');
    expect(last()?.query).toMatchObject({ filters: [{ values: ['HOST', 'VENUE'] }] });
  });

  it('shows only what one research found, and everything again', async () => {
    await open();
    await press('strategic-history');
    await press('strategic-history-job1');
    expect(last()?.job_id).toBe('job1');
    await press('strategic-history');
    await press('strategic-history-none');
    expect(last()?.job_id).toBeNull();
  });

  it('reads the next page, and its own file has the table’s columns', async () => {
    const page: Answer = ({ query }) => {
      const row = result(query.page === 1 ? VENUE : COMMUNITY, { id: `p${query.page}` });
      return { strategicResultsTable: { rows: [row], total: 2 } };
    };
    serve([[docs.CrmAppStrategicResultsTableDocument, page]]);
    await open();
    await press('strategic-load-more');
    expect(screen.getByTestId('strategic-result-c1')).toBeOnTheScreen();
    expect(screen.queryByTestId('strategic-load-more')).toBeNull();

    const write = jest.requireMock('expo-file-system/legacy').writeAsStringAsync as jest.Mock;
    await press('strategic-tools-open');
    await press('strategic-tools-download-loaded-csv');
    const [header, first] = String(write.mock.calls[0]?.[1]).split(/\r?\n/);
    expect(header).toContain('Straight-line distance');
    expect(first).toContain('Brew Lab');
    expect(first).toContain('₹500 a person');
    expect(first).toContain('Not onboarded');
  });

  it('says nothing was found, and what to do about it', async () => {
    serve([table([])]);
    await open();
    expect(screen.getByText(/^Nothing found yet\./)).toBeOnTheScreen();
  });

  it('updates one in the CRM, and researches one again', async () => {
    const sync: Answer = () => ({ syncStrategicCrm: { message: 'Lead updated.' } });
    serve([
      [docs.CrmAppSyncStrategicCrmDocument, sync],
      [docs.CrmAppRefreshStrategicResearchDocument, () => ({ refreshStrategicResearch: {} })],
    ]);
    await open();
    await rowAction('v1', 'sync');
    expect(callsTo(docs.CrmAppSyncStrategicCrmDocument)).toEqual([{ id: 'v1' }]);
    notice('results', 'CRM: Lead updated.');
    await rowAction('v1', 'refresh');
    expect(callsTo(docs.CrmAppRefreshStrategicResearchDocument)).toEqual([
      { anchor_id: 'e1', target_id: 'v1' },
    ]);
    notice('results', 'Research started for Brew Lab.');
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toHaveLength(2);
  });

  it('says why either was refused, and reads nothing again', async () => {
    await open();
    await rowAction('v1', 'sync');
    notice('results', 'unexpected operation');
    await rowAction('v1', 'refresh');
    notice('results', 'unexpected operation');
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([]);
  });

  it('opens its lead in the app and its records in the browser; only those it has', async () => {
    const partner = { ...VENUE, partner_url: 'https://onboarding.example/venues/v1' };
    serve([table([result(partner), result(COMMUNITY)])]);
    await open();
    await rowAction('v1', 'crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
    await rowAction('v1', 'onboarding');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://onboarding.example/venues/v1');
    await rowAction('v1', 'strategic');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://onboarding.example/strategic/e1');

    await press('strategic-more-c1');
    for (const key of ['crm', 'onboarding', 'strategic'])
      expect(screen.queryByTestId(`strategic-result-menu-${key}`)).toBeNull();
    await press('strategic-result-menu-cancel');
    expect(screen.queryByTestId('strategic-result-menu')).toBeNull();
  });
});

describe('the picked partner', () => {
  const card = () => within(screen.getByTestId('strategic-selected'));

  it('opens under its row with both distances, and closes', async () => {
    await open();
    await press('strategic-row-v1');
    expect(callsTo(docs.CrmAppStrategicScoreEvidenceDocument)).toEqual([
      { anchor_id: 'e1', target_id: 'v1' },
    ]);
    expect(card().getByText('2.1 km')).toBeOnTheScreen();
    expect(card().getByText('3.2 km, 12 min')).toBeOnTheScreen();
    expect(card().getByText('Not measured')).toBeOnTheScreen();
    expect(card().getByText('Shared: pottery, art')).toBeOnTheScreen();
    await press('strategic-selected-crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
    await press('strategic-selected-clear');
    expect(screen.queryByTestId('strategic-selected')).toBeNull();
  });

  it('without a place, a score, a lead or a shared interest says what is missing', async () => {
    const bare = pair({ target: COMMUNITY, forward: null, matching_topics: [], distance_km: null });
    serve([[docs.CrmAppStrategicScoreEvidenceDocument, () => ({ strategicScoreEvidence: bare })]]);
    await open();
    await press('strategic-row-c1');
    expect(card().getAllByText('Not known')).toHaveLength(2);
    expect(card().getByText('Compatibility: Not scored')).toBeOnTheScreen();
    expect(card().queryByText(/^Shared/)).toBeNull();
    expect(card().queryByTestId('strategic-selected-crm')).toBeNull();
  });

  it('says why it could not be read', async () => {
    const down: Answer = () => {
      throw new Error('No answer.');
    };
    serve([[docs.CrmAppStrategicScoreEvidenceDocument, down]]);
    await open();
    await press('strategic-row-v1');
    expect(card().getByText('No answer.')).toBeOnTheScreen();
  });

  it('measures the route and reads it back; a route nobody found says why', async () => {
    let route: object = { driving: { minutes: 9 }, notes: [] };
    serve([[docs.CrmAppRefreshStrategicRouteDocument, () => ({ refreshStrategicRoute: route })]]);
    await open();
    await press('strategic-row-v1');
    await press('strategic-selected-route');
    expect(callsTo(docs.CrmAppStrategicScoreEvidenceDocument)).toHaveLength(2);
    expect(screen.queryByTestId('strategic-selected-notice')).toBeNull();
    route = { driving: null, notes: ['No road.', 'Try later.'] };
    await press('strategic-selected-route');
    notice('selected', 'No route found: No road. Try later.');
    route = { driving: null, notes: [] };
    await press('strategic-selected-route');
    notice('selected', 'No route found: Not known');
  });
});

describe('the map', () => {
  const map = () => screen.getByTestId('strategic-map');
  const say = async (message: object) => {
    const nativeEvent = { data: JSON.stringify(message) };
    fireEvent(map(), 'message', { nativeEvent });
    await settle();
  };
  const network = (over: object): Answers[number] => [
    docs.CrmAppStrategicMapNetworkDocument,
    () => ({
      strategicMapNetwork: { nodes: [], total: 0, unplaced: 0, truncated: false, ...over },
    }),
  ];

  it('opens on the partner it was asked to show', async () => {
    await open();
    await rowAction('v1', 'map');
    expect(map().props.source.html).toContain('"name":"Brew Lab"');
    expect(map().props.source.html).toContain('"radiusKm":5');
    expect(injected).toHaveBeenLastCalledWith('choose("v1");true;');
    injected.mockClear();
    fireEvent(map(), 'loadEnd');
    expect(injected).toHaveBeenCalledWith('choose("v1");true;');
    expect(screen.getByTestId('strategic-selected')).toBeOnTheScreen();
    expect(screen.queryByTestId('strategic-results')).toBeNull();
    await press('strategic-map-fit');
    expect(injected).toHaveBeenLastCalledWith('fit([]);true;');
    await press('strategic-view-list');
    expect(screen.getByTestId('strategic-selected')).toBeOnTheScreen();
  });

  it('a press on one pin picks it; on a crowded one it asks which', async () => {
    const far = { ...COMMUNITY, location_precision: 'AREA' };
    const nodes = [
      { entity: VENUE, distance_km: null },
      { entity: far, distance_km: 2.13 },
      { entity: { ...VENUE, id: 'lost', lat: null, lng: null }, distance_km: null },
    ];
    serve([network({ nodes, total: 3 })]);
    await open();
    await press('strategic-view-map');
    expect(map().props.source.html).not.toContain('"lost"');
    await say({ type: 'press', ids: ['v1'] });
    expect(injected).toHaveBeenLastCalledWith('choose("v1");true;');

    await say({ type: 'press', ids: ['v1', 'c1'] });
    expect(screen.getByText('2 partners here. Open the list.')).toBeOnTheScreen();
    expect(screen.getByText('Brew Lab, Venue')).toBeOnTheScreen();
    expect(screen.getByText('Makers Club, Community, about 2.1 km')).toBeOnTheScreen();
    await press('strategic-crowd-zoom');
    expect(injected).toHaveBeenLastCalledWith('fit(["v1","c1"]);true;');
    await say({ type: 'press', ids: ['v1', 'c1'] });
    await press('strategic-crowd-c1');
    expect(injected).toHaveBeenLastCalledWith('choose("c1");true;');
  });

  it('says what it leaves out', async () => {
    serve([network({ nodes: [], total: 600, unplaced: 2, truncated: true })]);
    await open();
    await press('strategic-view-map');
    expect(screen.getByText(/^2 matches have no known location/)).toBeOnTheScreen();
    expect(screen.getByText('The map shows the first 0 of 600 matches.')).toBeOnTheScreen();
  });

  it('never researched: no circle, and the box holds the partners or there is none', async () => {
    const job: Answers[number] = [
      docs.CrmAppStrategicResearchJobDocument,
      () => ({ strategicResearchJob: null }),
    ];
    serve([job]);
    await open();
    await press('strategic-view-map');
    expect(map().props.source.html).toContain('"radiusKm":null,"bounds":{"north":26.85');
    screen.unmount();
    serve([network({}), job]);
    await open();
    await press('strategic-view-map');
    expect(screen.getByText('No partners match yet.')).toBeOnTheScreen();
    expect(map().props.source.html).toContain('"bounds":null');
  });

  it('says so when there is no key, no answer, or Google’s map does not load', async () => {
    const key = (read: Answer) => serve([[docs.CrmAppMapsKeyDocument, read]]);
    key(() => ({ publicClientConfig: { google_maps_api_key: '' } }));
    await open();
    await press('strategic-view-map');
    expect(screen.getByTestId('strategic-map-no-key')).toBeOnTheScreen();

    await press('strategic-view-list');
    key(() => {
      throw new Error('down');
    });
    await press('strategic-view-map');
    expect(screen.getByTestId('strategic-map-failed')).toBeOnTheScreen();

    await press('strategic-view-list');
    serve();
    await press('strategic-view-map');
    await say({ type: 'nothing known' });
    expect(map()).toBeOnTheScreen();
    await say({ type: 'failed' });
    expect(screen.getByTestId('strategic-map-failed')).toBeOnTheScreen();
  });
});

describe('a partner’s contacts', () => {
  const sheet = () => within(screen.getByTestId('strategic-contact-sheet'));
  const details = (over: object): Answers[number] => [
    docs.CrmAppStrategicContactDocument,
    () => ({
      strategicContact: {
        entity: COMMUNITY,
        contacts: [],
        website: null,
        instagram_url: null,
        booking_links: [],
        last_verified_at: null,
        ...over,
      },
    }),
  ];

  it('are read only when opened, each with its source', async () => {
    await open();
    expect(callsTo(docs.CrmAppStrategicContactDocument)).toEqual([]);
    await press('strategic-contact-v1');
    expect(callsTo(docs.CrmAppStrategicContactDocument)).toEqual([{ id: 'v1' }]);
    expect(sheet().getByText('Ravi, Manager')).toBeOnTheScreen();
    expect(sheet().getByText('9811000001 (Verified)')).toBeOnTheScreen();
    expect(sheet().getByText('Source: CRM lead')).toBeOnTheScreen();
    expect(sheet().getByText('https://book.example/brew')).toBeOnTheScreen();
    expect(sheet().queryByText(/ftp:/)).toBeNull();
    expect(sheet().getByText(/audit log/)).toBeOnTheScreen();
    await press('strategic-contact-whatsapp');
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://wa.me/919811000001');
    await press('strategic-contact-sheet-close');
    expect(screen.queryByTestId('strategic-contact-sheet')).toBeNull();
  });

  it('copies a number or an email, and says when the phone refuses', async () => {
    await open();
    await press('strategic-contact-v1');
    await press('strategic-contact-copy-phone');
    expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('9811000001');
    expect(screen.getByTestId('strategic-copied')).toHaveTextContent('Copied');
    jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false);
    await press('strategic-contact-copy-email');
    expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('ravi@brew.example');
    expect(screen.getByTestId('strategic-copied')).toHaveTextContent('Could not copy');
  });

  it('call, AI call and email go through its own CRM lead', async () => {
    const lead = { kind: 'VENUE_LEAD', to: '9811000001', leadName: 'Brew Lab' };
    await open();
    await press('strategic-contact-v1');
    await press('strategic-contact-call');
    expect(mockNavigate).toHaveBeenCalledWith('Call', {
      ...lead,
      id: 'lead-v1',
      contactName: 'Ravi',
    });
    expect(screen.queryByTestId('strategic-contact-sheet')).toBeNull();

    await press('strategic-contact-v1');
    await press('strategic-contact-ai-call');
    const aiCall = () => mockAiCall.mock.calls.at(-1)?.[0];
    expect(aiCall().lead).toEqual({ ...lead, leadId: 'lead-v1', contactName: 'Ravi' });
    act(() => aiCall().onClose());
    expect(aiCall().lead).toBeNull();

    await press('strategic-contact-v1');
    await press('strategic-contact-email');
    const compose = () => mockEmail.mock.calls.at(-1)?.[0];
    expect(compose()).toMatchObject({
      kind: 'VENUE_LEAD',
      id: 'lead-v1',
      target: { displayName: 'Ravi', email: 'ravi@brew.example' },
    });
    act(() => {
      compose().onResult('Email sent.', true);
      compose().onClose();
    });
    says('strategic-email-result', 'Email sent.');
    act(() => compose().onResult('Refused.', false));
    says('strategic-email-result', 'Refused.');
    await press('strategic-email-result-close');
    expect(screen.queryByTestId('strategic-email-result')).toBeNull();
  });

  it('an unnamed contact is called by the partner’s name, and the lead opens', async () => {
    const unnamed = contact({ name: '', role: '', email: '', whatsapp: '', source_url: '' });
    serve([details({ entity: VENUE, contacts: [unnamed] })]);
    await open();
    await press('strategic-row-v1');
    await press('strategic-selected-contact');
    expect(sheet().queryByText('Contact person')).toBeNull();
    expect(sheet().queryByTestId('strategic-contact-email')).toBeNull();
    expect(sheet().queryByTestId('strategic-contact-whatsapp')).toBeNull();
    await press('strategic-contact-call');
    expect(mockNavigate.mock.calls[0]?.[1]).toMatchObject({ contactName: 'Brew Lab' });
    await press('strategic-contact-v1');
    await press('strategic-contact-crm');
    expect(mockPush).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'lead-v1' });
  });

  it('without a lead there is nowhere to log a call, so none is offered', async () => {
    const found = contact({ whatsapp_verified: false, source: 'RESEARCH' });
    serve([details({ contacts: [found] })]);
    await open();
    await press('strategic-contact-c1');
    expect(sheet().getByText('9811000001 (Not verified)')).toBeOnTheScreen();
    for (const key of ['call', 'ai-call', 'email', 'crm', 'website', 'instagram'])
      expect(sheet().queryByTestId(`strategic-contact-${key}`)).toBeNull();
    expect(sheet().getByText(/so every message is logged there/)).toBeOnTheScreen();
    expect(sheet().getByText('Not known')).toBeOnTheScreen();
  });

  it('also open from the ⋮ of a row', async () => {
    await open();
    await rowAction('v1', 'contact');
    expect(callsTo(docs.CrmAppStrategicContactDocument)).toEqual([{ id: 'v1' }]);
  });

  it('says there are none, or why they were refused', async () => {
    serve([details({})]);
    await open();
    await press('strategic-contact-c1');
    expect(sheet().getByText('No contact details are known yet.')).toBeOnTheScreen();
    await press('strategic-contact-sheet-close');
    const refuse: Answer = () => {
      throw new Error('You may not see contacts.');
    };
    serve([[docs.CrmAppStrategicContactDocument, refuse]]);
    await press('strategic-contact-v1');
    expect(sheet().getByText('You may not see contacts.')).toBeOnTheScreen();
  });
});

describe('the scores', () => {
  const sheet = () => within(screen.getByTestId('strategic-score-sheet'));

  it('explain every point both ways, what is not proven, and the pages behind them', async () => {
    await open();
    await press('strategic-scores-v1');
    expect(sheet().getByText('Brew Lab for Clay Circle')).toBeOnTheScreen();
    expect(sheet().getByText('Clay Circle for Brew Lab')).toBeOnTheScreen();
    expect(sheet().getByText('16 of 20')).toBeOnTheScreen();
    expect(sheet().getByText('Measured between exact locations: 2.1 km')).toBeOnTheScreen();
    expect(sheet().getByText('Not proven, so no points')).toBeOnTheScreen();
    expect(sheet().getByText('Not scored yet.')).toBeOnTheScreen();
    expect(sheet().getByText('past events: Clay night')).toBeOnTheScreen();
    expect(sheet().getByText('“We hosted a clay night”')).toBeOnTheScreen();
    fireEvent.press(sheet().getByLabelText('Open page'));
    expect(mockOpenURL).toHaveBeenCalledWith('https://brew.example/events');
    await press('strategic-score-sheet-close');
    expect(screen.queryByTestId('strategic-score-sheet')).toBeNull();
    await rowAction('v1', 'scores');
    expect(sheet().getByText('Brew Lab for Clay Circle')).toBeOnTheScreen();
  });

  it('are worked out again on request; a refusal changes nothing', async () => {
    const proven = { ...score(90), breakdown: score(90).breakdown.slice(0, 2) };
    const again = pair({ forward: proven, evidence: [] });
    let read = pair();
    const calculate: Answer = () => {
      read = again;
      return { calculateStrategicCompatibility: again };
    };
    const answers: Answers = [
      [docs.CrmAppStrategicScoreEvidenceDocument, () => ({ strategicScoreEvidence: read })],
    ];
    serve(answers);
    await open();
    await press('strategic-row-v1');
    await press('strategic-selected-scores');
    await press('strategic-rescore');
    notice('score', 'unexpected operation');
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toEqual([]);

    serve([...answers, [docs.CrmAppCalculateStrategicCompatibilityDocument, calculate]]);
    await press('strategic-rescore');
    notice('score', 'Scores updated.');
    expect(sheet().getByText('Compatibility: 90')).toBeOnTheScreen();
    expect(sheet().queryByText('Not proven, so no points')).toBeNull();
    expect(sheet().getByText(/^No public page proved/)).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStrategicEntityDocument)).toHaveLength(1);
  });

  it('say why they could not be read', async () => {
    const down: Answer = () => {
      throw new Error('No answer.');
    };
    serve([[docs.CrmAppStrategicScoreEvidenceDocument, down]]);
    await open();
    await press('strategic-row-v1');
    await press('strategic-selected-clear');
    await press('strategic-scores-v1');
    expect(sheet().getByText('No answer.')).toBeOnTheScreen();
  });
});
