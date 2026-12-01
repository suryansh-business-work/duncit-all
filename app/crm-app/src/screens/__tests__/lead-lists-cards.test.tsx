import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { useCardFactsStore } from '@/features/leads-list/cardFacts';
import { CrmAppVerifyEmailDocument } from '@/graphql/emailVerification';
import * as docs from '@/graphql/leadLists';
import { CrmAppContactEmailStatusesDocument } from '@/graphql/leadTabs';
import { gqlRequest } from '@/services/graphql.client';
import { STORAGE_KEYS } from '@/services/secure-storage';
import { pressHeaderRight, renderWithTheme } from '@/test-utils';
import { LeadListScreen } from '../leads/LeadListScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), setOptions: jest.fn() };
let mockKind = 'VENUE_LEAD';
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { kind: mockKind } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** Leads › one kind › the cards: which facts they show, the email badge and the quality quick view. */

const request = gqlRequest as jest.Mock;
const stored = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const WAIT = { timeout: 3000 };
const row = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  name: 'Smash Arena',
  city: 'Pune',
  lead_status: 'New',
  priority: 'High',
  assigned_to: 'Asha',
  next_follow_up_date: null,
  created_at: '2026-11-02T06:00:00.000Z',
  super_category: { name: 'Sports' },
  contacts: [{ mobile_number: '9811000001', email: 'Hello@smash.example' }],
  is_duplicate: false,
  distance_km: null,
  geo_precision: null,
  quality: {
    score: 72.4,
    classification_label: 'Warm',
    tone: 'warning',
    qualification: 'QUALIFIED',
    verification: 'IN_PROGRESS',
  },
  matched_user: null,
  ...over,
});
const BREAKDOWN = {
  result: {
    score: 72.5,
    max_score: 100,
    criteria: [
      { key: 'reach', name: 'Reach', max: 40, earned: 32.5, status: 'VERIFIED' },
      { key: 'space', name: 'Space', max: 60, earned: 40, status: 'SOMETHING_NEW' },
    ],
  },
};

let rows: ReturnType<typeof row>[];
let quality: () => unknown;
let verify: () => unknown;
const serve = () =>
  request.mockImplementation(async (doc: unknown) => {
    if (doc === docs.CrmAppVenueLeadsTableDocument)
      return { venueLeadsTable: { total: rows.length, unplaced: null, rows } };
    if (doc === docs.CrmAppCreatorLeadsTableDocument)
      return { creatorLeadsTable: { total: rows.length, unplaced: null, rows } };
    if (doc === CrmAppContactEmailStatusesDocument)
      return {
        crmEmailStatuses: [
          {
            email: 'hello@smash.example',
            status: 'VERIFIED',
            checked_at: '2026-11-20T10:00:00.000Z',
            suggestion: '',
          },
        ],
      };
    if (doc === CrmAppVerifyEmailDocument) return verify();
    if (doc === docs.CrmAppLeadQualityQuickViewDocument) return { crmLeadQuality: quality() };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const open = async () => {
  renderWithTheme(<LeadListScreen />);
  await screen.findByTestId('lead-list-row-v1', {}, WAIT);
};
const openCards = () => {
  pressHeaderRight(mockNav.setOptions);
  fireEvent.press(screen.getByTestId('lead-list-tools-cards'));
};

beforeEach(() => {
  jest.clearAllMocks();
  stored.clear();
  useCardFactsStore.setState({ choices: {}, hydrated: false });
  mockKind = 'VENUE_LEAD';
  rows = [row()];
  quality = () => BREAKDOWN;
  verify = () => ({
    crmVerifyEmail: {
      status: 'INVALID',
      created_at: '2026-12-01T10:00:00.000Z',
      suggestion: '',
    },
  });
  serve();
});

describe('Show on cards', () => {
  it('starts as the portal’s table does, and shows or hides each fact', async () => {
    await open();
    expect(screen.getByText('Not on Duncit')).toBeOnTheScreen();
    expect(screen.getByText('Pune')).toBeOnTheScreen();
    expect(screen.queryByText(/Created: /)).toBeNull();
    expect(screen.queryByTestId('lead-list-verification-v1')).toBeNull();

    openCards();
    expect(screen.getByTestId('card-fact-verification')).toHaveProp('aria-checked', false);
    expect(screen.getByTestId('card-fact-email')).toHaveProp('aria-checked', true);
    expect(screen.queryByTestId('card-fact-distance')).toBeNull();
    for (const fact of ['created', 'superCategory', 'verification', 'devices', 'assignedTo'])
      fireEvent.press(screen.getByTestId(`card-fact-${fact}`));
    fireEvent.press(screen.getByTestId('card-facts-close'));

    expect(screen.getByText('Pune · Sports')).toBeOnTheScreen();
    expect(screen.getByText('Created: 02 Nov 2026')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('lead-list-verification-v1')).getByText('Verification in progress'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Not on Duncit')).toBeNull();
  });

  it('is kept on the phone per kind, and goes back to the default on Reset', async () => {
    await open();
    openCards();
    fireEvent.press(screen.getByTestId('card-fact-city'));
    await waitFor(() =>
      expect(JSON.parse(stored.get(STORAGE_KEYS.leadCardFacts) ?? '{}')).toEqual({
        VENUE_LEAD: { city: false },
      }),
    );
    expect(screen.queryByText('Pune')).toBeNull();
    fireEvent.press(screen.getByTestId('card-facts-reset'));
    expect(screen.getByText('Pune')).toBeOnTheScreen();
    await waitFor(() =>
      expect(JSON.parse(stored.get(STORAGE_KEYS.leadCardFacts) ?? '{}')).toEqual({}),
    );
  });

  it('opens with what was kept', async () => {
    stored.set(STORAGE_KEYS.leadCardFacts, '{"VENUE_LEAD":{"city":false,"status":false}}');
    await open();
    await waitFor(() => expect(screen.queryByText('Pune')).toBeNull());
    expect(screen.queryByText('New')).toBeNull();
    expect(screen.getByText('High')).toBeOnTheScreen();
  });

  it('draws no chips row when its facts are all off, and no email lookup without the email', async () => {
    stored.set(
      STORAGE_KEYS.leadCardFacts,
      '{"VENUE_LEAD":{"quality":false,"status":false,"priority":false,"email":false}}',
    );
    await useCardFactsStore.getState().hydrate();
    await open();
    expect(screen.queryByText('72 · Warm')).toBeNull();
    expect(screen.queryByTestId('lead-quality-quickview-v1')).toBeNull();
    expect(screen.queryByText('Hello@smash.example')).toBeNull();
    expect(callsTo(CrmAppContactEmailStatusesDocument)).toHaveLength(0);
  });

  it('never says "Not on Duncit" of a kind the server does not match to accounts', async () => {
    mockKind = 'CREATOR_LEAD';
    rows = [row({ extra: 'Instagram' })];
    await open();
    expect(screen.queryByText('Not on Duncit')).toBeNull();
    expect(screen.getByText('Instagram · Pune')).toBeOnTheScreen();
    openCards();
    expect(screen.queryByTestId('card-fact-devices')).toBeNull();
  });

  it('shows the matched account’s last activity alone when Devices is off', async () => {
    rows = [row({ matched_user: { platforms_used: [], last_activity_at: null } })];
    stored.set(STORAGE_KEYS.leadCardFacts, '{"VENUE_LEAD":{"devices":false}}');
    await useCardFactsStore.getState().hydrate();
    await open();
    expect(screen.getByText('Last activity: Not recorded yet')).toBeOnTheScreen();
    expect(screen.queryByText(/Devices/)).toBeNull();
  });
});

describe('Email verification on a card', () => {
  it('looks every listed email up once, and checks one when its badge is tapped', async () => {
    rows = [
      row(),
      row({ id: 'v2', name: 'Nomad', contacts: [{ mobile_number: null, email: 'n@x.co' }] }),
      row({ id: 'v3', name: 'No email', contacts: [] }),
    ];
    await open();
    expect(await screen.findByTestId('email-status-verified', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByText('Not checked')).toBeOnTheScreen();
    expect(callsTo(CrmAppContactEmailStatusesDocument)).toEqual([
      [expect.anything(), { emails: ['hello@smash.example', 'n@x.co'] }],
    ]);
    await act(async () => fireEvent.press(screen.getByTestId('email-status-not_checked')));
    expect(callsTo(CrmAppVerifyEmailDocument)[0]?.[1]).toEqual({ email: 'n@x.co' });
    expect(screen.getByTestId('email-status-invalid')).toBeOnTheScreen();
    // Checking an email never opens the lead.
    expect(mockNav.navigate).not.toHaveBeenCalled();
  });

  it('says why a check failed', async () => {
    verify = () => {
      throw new Error('The verifier is down');
    };
    await open();
    const badge = await screen.findByTestId('email-status-verified', {}, WAIT);
    await act(async () => fireEvent.press(badge));
    expect(
      within(screen.getByTestId('lead-list-error')).getByText('The verifier is down'),
    ).toBeOnTheScreen();
  });
});

describe('Quality quick view', () => {
  const openQuickView = async () => {
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('lead-quality-quickview-v1')));
  };

  it('lists what each criterion earned and the total, then opens the lead on its quality tab', async () => {
    await openQuickView();
    expect(callsTo(docs.CrmAppLeadQualityQuickViewDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
    });
    const reach = within(screen.getByTestId('lead-quality-quickview-reach'));
    expect(reach.getByText('Reach')).toBeOnTheScreen();
    expect(reach.getByText('32.5/40')).toBeOnTheScreen();
    expect(reach.getByText('Verified')).toBeOnTheScreen();
    // A status this build does not know reads as pending.
    expect(
      within(screen.getByTestId('lead-quality-quickview-space')).getByText('Pending'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('lead-quality-quickview-total')).getByText('72.5/100'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-quality-open-full'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', {
      kind: 'VENUE_LEAD',
      id: 'v1',
      tab: 'quality',
    });
    expect(screen.queryByTestId('lead-quality-sheet')).toBeNull();
  });

  it('says when the breakdown cannot be read, and reads it again on Retry', async () => {
    quality = () => {
      throw new Error('Scores are down');
    };
    await openQuickView();
    expect(
      screen.getByText('The breakdown could not be loaded. Scores are down'),
    ).toBeOnTheScreen();
    quality = () => BREAKDOWN;
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(screen.getByTestId('lead-quality-quickview-list')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-quality-sheet-close'));
    expect(screen.queryByTestId('lead-quality-sheet')).toBeNull();
  });

  it('says a lead is not scored yet', async () => {
    rows = [row({ quality: null })];
    quality = () => ({ result: null });
    await openQuickView();
    expect(
      within(screen.getByTestId('lead-quality-sheet')).getAllByText('Not scored yet'),
    ).toHaveLength(2);
  });
});
