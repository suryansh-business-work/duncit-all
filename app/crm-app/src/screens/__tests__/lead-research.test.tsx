import * as FileSystem from 'expo-file-system/legacy';
import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import * as jobDocs from '@/graphql/backgroundJobs';
import { CrmAppNearbyLocationsDocument } from '@/graphql/leadLists';
import * as docs from '@/graphql/leadResearch';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { CandidateScreen } from '../lead-research/CandidateScreen';
import { LeadDiscoveryScreen } from '../lead-research/LeadDiscoveryScreen';
import { LeadResearchScreen } from '../lead-research/LeadResearchScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

const request = gqlRequest as jest.Mock;
const CANDIDATE = {
  id: 'k1',
  lead_type: 'VENUE_LEAD',
  origin: 'DISCOVERY',
  name: 'Board Game Cafe',
  city: 'Pune',
  area: 'Baner',
  address: '12 Main Rd',
  category: 'Cafe',
  description: 'Games night every Friday',
  phones: ['9811000001'],
  emails: ['hi@bgc.in', 'events@bgc.in'],
  website: 'https://bgc.in',
  instagram_handle: 'bgcpune',
  instagram_url: '',
  score: 78.4,
  qualification: 'QUALIFIED',
  classification_label: 'Hot',
  tone: 'success',
  missing_evidence: ['Opening hours'],
  skipped_checks: ['Google Maps is not set up'],
  status: 'NEW',
  crm_lead_id: null,
  decided_at: null,
  decided_by: null,
  decision_note: '',
  created_at: '2026-11-25T10:00:00.000Z',
  duplicates: [
    { entity_type: 'HOST_LEAD', lead_id: 'h1', lead_name: 'Game Hosts', match: 'phone' },
  ],
  sources: [
    {
      kind: 'GOOGLE_MAPS',
      url: 'https://maps.example/bgc',
      title: 'BGC on Maps',
      text: 'Board games every Friday night',
    },
  ],
  evidence: [
    {
      item_key: 'social_recent',
      status: 'VERIFIED',
      evidence: 'Posted 2 days ago',
      source_url: 'https://instagram.com/p/1',
      notes: 'Own photos',
      via: 'AI',
      decided_at: '2026-11-25T10:05:00.000Z',
      actor: { name: 'Priya' },
    },
  ],
  result: {
    gates: [{ key: 'unique', name: 'Not in the CRM', state: 'FAILED' }],
    criteria: [
      {
        key: 'social',
        name: 'Social presence',
        max: 20,
        earned: 12.345,
        status: 'PARTIAL',
        items: [
          {
            key: 'social_recent',
            name: 'Recent posts',
            points: 10,
            earned: 10,
            status: 'VERIFIED',
          },
        ],
      },
    ],
  },
};
const OTHER = {
  ...CANDIDATE,
  id: 'k2',
  lead_type: 'HOST_LEAD',
  name: 'Run Club',
  area: '',
  score: null,
  qualification: 'PENDING_VERIFICATION',
  classification_label: '',
  phones: [],
  emails: [],
  instagram_handle: '',
  duplicates: [],
  missing_evidence: [],
};
const JOB = {
  id: 'j1',
  status: 'RUNNING',
  label: 'Cafes in Pune',
  total: 20,
  succeeded: 5,
  failed: 0,
  error_message: '',
  created_at: '2026-11-25T10:00:00.000Z',
  finished_at: null,
  lead_type: 'VENUE_LEAD',
  city: 'Pune',
  locality: 'Baner',
  category: 'Cafe',
  keywords: 'board games',
  min_score: 60.5,
  sources: ['INSTAGRAM'],
  queries: ['cafes in baner', 'board game cafe pune'],
  plan_note: 'Searching cafes near Baner first.',
  searches_run: 1,
  failures: [{ id: 'f1', message: 'Instagram blocked this search' }],
  stats: {
    found: 30,
    saved: 12,
    qualifying: 5,
    duplicates: 2,
    already_queued: 3,
    refused: 1,
  },
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppLeadCandidatesDocument)
      return { crmLeadCandidatesTable: { total: 2, rows: [CANDIDATE, OTHER] } };
    if (doc === jobDocs.CrmAppBackgroundJobsDocument) return { myBackgroundJobs: [] };
    if (doc === CrmAppNearbyLocationsDocument)
      return {
        locations: [
          { city: 'Pune', location_zones: [{ zone_name: 'Baner' }] },
          { city: 'Mumbai', location_zones: [{ zone_name: 'Bandra' }] },
        ],
      };
    if (doc === docs.CrmAppLeadCandidateDocument) return { crmLeadCandidate: CANDIDATE };
    if (doc === docs.CrmAppDiscoveryJobsDocument)
      return {
        crmLeadDiscoveryJobs: [
          JOB,
          {
            ...JOB,
            id: 'j2',
            status: 'FAILED',
            succeeded: 0,
            error_message: 'Search quota used up',
          },
        ],
      };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  serve();
});

describe('LeadResearchScreen', () => {
  it('lists candidates newest first, filters by status, and opens one', async () => {
    renderWithTheme(<LeadResearchScreen />);
    expect(await screen.findByText('Board Game Cafe', {}, { timeout: 2000 })).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('queue-status-ADDED'));
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppLeadCandidatesDocument).at(-1)?.[1].query).toMatchObject({
          sort_by: 'created_at',
          sort_dir: 'desc',
          filters: [{ field: 'status', op: 'in', values: ['ADDED'] }],
        }),
      { timeout: 2000 },
    );
    fireEvent.press(screen.getByTestId('candidate-row-k1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('Candidate', { id: 'k1' });
  });

  it('shows discoveries with progress, cancels a running one, retries a failed one, and narrows the queue to a job', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppCancelDiscoveryDocument,
          () => ({ cancelCrmLeadDiscovery: { id: 'j1', status: 'CANCELLED' } }),
        ],
        [
          docs.CrmAppRetryDiscoveryDocument,
          () => ({ retryCrmLeadDiscovery: { id: 'j2', status: 'RUNNING' } }),
        ],
      ]),
    );
    renderWithTheme(<LeadResearchScreen />);
    fireEvent.press(screen.getByTestId('research-tab-discoveries'));
    expect(await screen.findByTestId('job-j1')).toBeOnTheScreen();
    expect(screen.getAllByText('5 of 20 qualifying leads found')).toHaveLength(1);
    expect(screen.getByText('Search quota used up')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('job-cancel-j1')));
    expect(callsTo(docs.CrmAppCancelDiscoveryDocument)[0]?.[1]).toEqual({ id: 'j1' });
    await act(async () => fireEvent.press(screen.getByTestId('job-retry-j2')));
    expect(callsTo(docs.CrmAppRetryDiscoveryDocument)[0]?.[1]).toEqual({ id: 'j2' });
    fireEvent.press(screen.getByTestId('discover-leads'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDiscovery');
    fireEvent.press(screen.getByTestId('job-show-j1'));
    expect(await screen.findByTestId('job-filter')).toBeOnTheScreen();
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppLeadCandidatesDocument).at(-1)?.[1].query.filters).toEqual([
          { field: 'job_id', op: 'eq', value: 'j1' },
        ]),
      { timeout: 2000 },
    );
    fireEvent.press(screen.getByTestId('job-filter-clear'));
    expect(screen.queryByTestId('job-filter')).toBeNull();
  });

  it('says a forbidden cancel in the portal’s words', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppCancelDiscoveryDocument,
          () => {
            throw new ApiError('no', 403, { code: 'FORBIDDEN' });
          },
        ],
      ]),
    );
    renderWithTheme(<LeadResearchScreen />);
    fireEvent.press(screen.getByTestId('research-tab-discoveries'));
    const cancel = await screen.findByTestId('job-cancel-j1');
    await act(async () => fireEvent.press(cancel));
    // Beside the job it was for, and only that one.
    expect(screen.getByTestId('job-error-j1')).toHaveTextContent(
      /Only the person who started this discovery can cancel it/,
    );
    expect(screen.queryByTestId('job-error-j2')).toBeNull();
  });
});

describe('the review queue', () => {
  const WAIT = { timeout: 2000 };
  const lastQuery = () => callsTo(docs.CrmAppLeadCandidatesDocument).at(-1)?.[1].query;
  const openQueue = async () => {
    renderWithTheme(<LeadResearchScreen />);
    await screen.findByTestId('candidate-row-k1', {}, WAIT);
  };

  it('shows what the portal’s row shows: score, place, contacts, duplicates, gaps and where it came from', async () => {
    await openQueue();
    const row = within(screen.getByTestId('candidate-card-k1'));
    expect(row.getByTestId('candidate-ring-k1')).toBeOnTheScreen();
    expect(row.getByText('Hot')).toBeOnTheScreen();
    expect(row.getByText(/Baner, Pune · @bgcpune/)).toBeOnTheScreen();
    expect(row.getByText('9811000001 · hi@bgc.in · +1 more')).toBeOnTheScreen();
    expect(row.getByText('1 CRM match')).toBeOnTheScreen();
    expect(row.getByText('Missing evidence: 1')).toBeOnTheScreen();
    expect(row.getByText(/^Discovery · /)).toBeOnTheScreen();
    // Nothing found for the other one is left out, never an empty label.
    const other = within(screen.getByTestId('candidate-card-k2'));
    expect(other.getByText('Not scored yet')).toBeOnTheScreen();
    expect(other.queryByText(/CRM match/)).toBeNull();
    expect(other.queryByText(/Missing evidence/)).toBeNull();
  });

  it('adds the ticked candidates together and lists every outcome with its reason', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppApproveCandidatesDocument,
          () => ({
            approveCrmLeadCandidates: [
              {
                candidate_id: 'k1',
                name: 'Board Game Cafe',
                outcome: 'DUPLICATE',
                crm_lead_id: null,
                message: 'Same phone',
              },
              {
                candidate_id: 'k2',
                name: 'Run Club',
                outcome: 'ADDED',
                crm_lead_id: 'h9',
                message: '',
              },
            ],
          }),
        ],
      ]),
    );
    await openQueue();
    expect(screen.queryByTestId('queue-bulk')).toBeNull();
    fireEvent.press(screen.getByTestId('candidate-tick-k1'));
    expect(screen.getByTestId('candidate-tick-k1')).toBeChecked();
    fireEvent.press(screen.getByTestId('queue-bulk-all'));
    fireEvent.press(screen.getByText('Add 2 to CRM'));
    await act(async () => fireEvent.press(screen.getByTestId('approve-dialog-confirm')));
    expect(callsTo(docs.CrmAppApproveCandidatesDocument)[0]?.[1]).toEqual({
      ids: ['k1', 'k2'],
      allow_unqualified: false,
    });
    const outcomes = within(screen.getByTestId('approval-outcomes'));
    expect(outcomes.getByText('1 of 2 added to the CRM')).toBeOnTheScreen();
    expect(outcomes.getByText('Same phone')).toBeOnTheScreen();
    expect(outcomes.queryByTestId('outcome-open-k1')).toBeNull();
    fireEvent.press(outcomes.getByTestId('outcome-open-k2'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'HOST_LEAD', id: 'h9' });
    // The ticks are spent, and the panel can be closed.
    expect(screen.queryByTestId('queue-bulk')).toBeNull();
    fireEvent.press(screen.getByTestId('approval-outcomes-close'));
    expect(screen.queryByTestId('approval-outcomes')).toBeNull();
  });

  it('rejects the ticked candidates and says how many, and leaves them ticked when cancelled', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppRejectCandidatesDocument, () => ({ rejectCrmLeadCandidates: 2 })],
      ]),
    );
    await openQueue();
    fireEvent.press(screen.getByTestId('candidate-tick-k1'));
    fireEvent.press(screen.getByTestId('candidate-tick-k2'));
    fireEvent.press(screen.getByTestId('bulk-reject'));
    fireEvent.press(screen.getByTestId('reject-dialog-cancel'));
    expect(screen.getByText('2 selected')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppRejectCandidatesDocument)).toHaveLength(0);
    fireEvent.press(screen.getByTestId('bulk-reject'));
    expect(screen.getByTestId('reject-note')).toHaveProp('multiline', true);
    expect(screen.getByTestId('reject-note')).toHaveProp('maxLength', 300);
    await act(async () => fireEvent.press(screen.getByTestId('reject-dialog-confirm')));
    expect(callsTo(docs.CrmAppRejectCandidatesDocument)[0]?.[1]).toEqual({
      ids: ['k1', 'k2'],
      note: null,
    });
    expect(screen.getByTestId('queue-rejected')).toHaveTextContent('2 candidates rejected.');
  });

  it('sorts by any column the server takes and filters by score, and a changed view drops the ticks', async () => {
    await openQueue();
    fireEvent.press(screen.getByTestId('candidate-tick-k1'));
    fireEvent.press(screen.getByTestId('queue-sort'));
    expect(screen.queryByTestId('queue-sort-sheet-origin')).toBeNull();
    fireEvent.press(screen.getByTestId('queue-sort-sheet-score'));
    await waitFor(
      () => expect(lastQuery()).toMatchObject({ sort_by: 'score', sort_dir: 'desc' }),
      WAIT,
    );
    expect(screen.queryByTestId('queue-bulk')).toBeNull();
    fireEvent.press(screen.getByTestId('queue-sort-sheet-close'));
    fireEvent.press(screen.getByTestId('queue-filters'));
    // Its name is found by the search; the server takes no filter on it.
    expect(screen.queryByTestId('queue-filter-name-value')).toBeNull();
    fireEvent.press(screen.getByTestId('queue-filter-score-op-gte'));
    fireEvent.changeText(screen.getByTestId('queue-filter-score-value'), '49.5');
    fireEvent.press(screen.getByTestId('queue-filter-lead_type-HOST_LEAD'));
    await act(async () => fireEvent.press(screen.getByTestId('queue-filter-apply')));
    await waitFor(
      () =>
        expect(lastQuery().filters).toEqual([
          { field: 'lead_type', op: 'in', values: ['HOST_LEAD'] },
          { field: 'score', op: 'gte', value: '49.5' },
        ]),
      WAIT,
    );
  });

  it('reads the queue again when it is pulled down, and says why it could not', async () => {
    await openQueue();
    const before = callsTo(docs.CrmAppLeadCandidatesDocument).length;
    await act(async () => screen.getByTestId('review-queue').props.onRefresh());
    expect(callsTo(docs.CrmAppLeadCandidatesDocument)).toHaveLength(before + 1);
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppLeadCandidatesDocument,
          () => {
            throw new Error('Access Denied');
          },
        ],
      ]),
    );
    await act(async () => screen.getByTestId('review-queue').props.onRefresh());
    expect(screen.getByText('Access Denied')).toBeOnTheScreen();
    expect(screen.getByTestId('candidate-row-k1')).toBeOnTheScreen();
  });

  it('shares the queue as a file with the portal’s columns', async () => {
    await openQueue();
    fireEvent.press(screen.getByTestId('queue-tools-open'));
    fireEvent.press(screen.getByTestId('queue-tools-download-loaded-csv'));
    await waitFor(() => expect(FileSystem.writeAsStringAsync).toHaveBeenCalled());
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
    expect(uri).toBe('file:///cache/crm-lead-candidates-loaded.csv');
    expect(text).toContain('Board Game Cafe');
    expect(text).toContain('"9811000001, hi@bgc.in, events@bgc.in"');
    expect(text).not.toContain('VENUE_LEAD');
  });
});

describe('discoveries', () => {
  const openDiscoveries = async () => {
    renderWithTheme(<LeadResearchScreen />);
    fireEvent.press(screen.getByTestId('research-tab-discoveries'));
    return within(await screen.findByTestId('job-j1'));
  };

  it('shows the request, every count, the plan and the searches that failed', async () => {
    const card = await openDiscoveries();
    const request1 = within(card.getByTestId('job-request-j1'));
    for (const chip of ['Baner, Pune', 'Cafe', 'Keywords: board games', 'Score 60.5+', 'Instagram'])
      expect(request1.getByText(chip)).toBeOnTheScreen();
    expect(card.getByTestId('stat-j1-already_queued')).toHaveProp(
      'aria-label',
      'Already queued: 3',
    );
    expect(card.getByTestId('stat-j1-refused')).toHaveProp('aria-label', 'Refused: 1');
    expect(card.getByTestId('stat-j1-searches')).toHaveProp('aria-label', 'Searches: 1 of 2');
    expect(card.getByText('Searching cafes near Baner first.')).toBeOnTheScreen();
    expect(card.getByTestId('job-failures-j1')).toHaveTextContent(/Instagram blocked this search/);
    expect(card.getByText(/^Venue lead · Started /)).toBeOnTheScreen();
    expect(card.queryByText('1. cafes in baner')).toBeNull();
    fireEvent.press(card.getByTestId('job-plan-j1'));
    expect(card.getByText('1. cafes in baner')).toBeOnTheScreen();
  });

  it('runs any finished discovery again, with its finish time, and only one at a time', async () => {
    let finish: (value: unknown) => void = () => undefined;
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppDiscoveryJobsDocument,
          () => ({
            crmLeadDiscoveryJobs: [
              { ...JOB, id: 'j3', status: 'COMPLETED', finished_at: '2026-11-25T11:00:00.000Z' },
            ],
          }),
        ],
        [
          docs.CrmAppRetryDiscoveryDocument,
          () =>
            new Promise((resolve) => {
              finish = resolve;
            }),
        ],
      ]),
    );
    renderWithTheme(<LeadResearchScreen />);
    fireEvent.press(screen.getByTestId('research-tab-discoveries'));
    const retry = await screen.findByTestId('job-retry-j3');
    expect(screen.getByText(/finished /)).toBeOnTheScreen();
    await act(async () => fireEvent.press(retry));
    expect(screen.getByTestId('job-retry-j3')).toHaveProp('aria-busy', true);
    await act(async () => fireEvent.press(screen.getByTestId('job-retry-j3')));
    expect(callsTo(docs.CrmAppRetryDiscoveryDocument)).toHaveLength(1);
    await act(async () => finish({ retryCrmLeadDiscovery: { id: 'j4', status: 'RUNNING' } }));
    // The new job shows under Background tasks at once.
    expect(callsTo(jobDocs.CrmAppBackgroundJobsDocument).length).toBeGreaterThan(0);
  });

  it('words a missing search key when a discovery is run again', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppRetryDiscoveryDocument,
          () => {
            throw new ApiError('no key', 400, { code: 'NOT_CONFIGURED' });
          },
        ],
      ]),
    );
    await openDiscoveries();
    await act(async () => fireEvent.press(screen.getByTestId('job-retry-j2')));
    expect(screen.getByTestId('job-error-j2')).toHaveTextContent(/Serper API key/);
  });

  it('opens on the discoveries with a message when one was just started, and says there are none yet', async () => {
    mockParams = { startedLabel: 'Cafes in Pune' };
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppDiscoveryJobsDocument, () => ({ crmLeadDiscoveryJobs: [] })],
      ]),
    );
    renderWithTheme(<LeadResearchScreen />);
    expect(await screen.findByTestId('discovery-started')).toHaveTextContent(
      /Cafes in Pune started/,
    );
    expect(await screen.findByText('Start one to find new leads for a city.')).toBeOnTheScreen();
  });
});

describe('CandidateScreen', () => {
  beforeEach(() => {
    mockParams = { id: 'k1' };
  });

  it('shows the candidate, its duplicate, what is missing and where it was found', async () => {
    renderWithTheme(<CandidateScreen />);
    expect(await screen.findByTestId('candidate-ring')).toHaveProp(
      'aria-label',
      expect.stringContaining('78'),
    );
    expect(screen.getByText('Hot')).toBeOnTheScreen();
    expect(screen.getByText('Game Hosts')).toBeOnTheScreen();
    expect(screen.getByText('Opening hours')).toBeOnTheScreen();
    expect(screen.getByText('BGC on Maps')).toBeOnTheScreen();
  });

  it('shows why it scored so: gates, criteria, evidence, gaps, skipped checks and sources', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithTheme(<CandidateScreen />);
    const breakdown = within(await screen.findByTestId('candidate-breakdown'));
    expect(breakdown.getByText(/Not in the CRM/)).toBeOnTheScreen();
    expect(breakdown.getByText('12.35 / 20')).toBeOnTheScreen();
    expect(breakdown.getByText('Recent posts: 10 / 10 (Verified)')).toBeOnTheScreen();
    const evidence = within(screen.getByTestId('candidate-evidence-social_recent'));
    expect(evidence.getByText('Recent posts')).toBeOnTheScreen();
    expect(evidence.getByText('Posted 2 days ago')).toBeOnTheScreen();
    expect(evidence.getByText('Own photos')).toBeOnTheScreen();
    expect(evidence.getByText(/Recorded by Priya on/)).toBeOnTheScreen();
    expect(screen.getByTestId('candidate-skipped')).toHaveTextContent(/Google Maps is not set up/);
    const sources = within(screen.getByTestId('candidate-sources'));
    expect(sources.getByText('Google Maps')).toBeOnTheScreen();
    expect(sources.getByText('Board games every Friday night')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('candidate-fact-phones')).getByText('9811000001'),
    ).toBeOnTheScreen();
    // Only a handle was found: it still opens the profile.
    fireEvent.press(screen.getByTestId('candidate-instagram'));
    expect(openURL).toHaveBeenCalledWith('https://www.instagram.com/bgcpune/');
    fireEvent.press(screen.getByTestId('duplicate-h1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'HOST_LEAD', id: 'h1' });
  });

  it('says what is not there: no score, no evidence, no sources, nothing missing', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppLeadCandidateDocument,
          () => ({
            crmLeadCandidate: {
              ...CANDIDATE,
              score: null,
              classification_label: '',
              result: null,
              evidence: [],
              sources: [],
              skipped_checks: [],
              missing_evidence: [],
              duplicates: [],
            },
          }),
        ],
      ]),
    );
    renderWithTheme(<CandidateScreen />);
    expect(await screen.findAllByText('Not scored yet')).toHaveLength(2);
    expect(screen.getByText('No evidence recorded yet.')).toBeOnTheScreen();
    expect(screen.getByText('No public pages were recorded for this candidate.')).toBeOnTheScreen();
    expect(screen.getByText('Every item has been checked.')).toBeOnTheScreen();
    expect(screen.queryByTestId('candidate-skipped')).toBeNull();
    expect(screen.queryByTestId('candidate-duplicates')).toBeNull();
  });

  it('says it was rejected', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppRejectCandidatesDocument, () => ({ rejectCrmLeadCandidates: 1 })],
      ]),
    );
    renderWithTheme(<CandidateScreen />);
    fireEvent.press(await screen.findByTestId('candidate-reject'));
    await act(async () => fireEvent.press(screen.getByTestId('reject-dialog-confirm')));
    expect(screen.getByTestId('candidate-rejected')).toHaveTextContent('1 candidate rejected.');
  });

  it('adds it to the CRM, allowing an unqualified one when asked, and reports the outcome', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppApproveCandidatesDocument,
          () => ({
            approveCrmLeadCandidates: [
              {
                candidate_id: 'k1',
                name: 'Board Game Cafe',
                outcome: 'ADDED',
                crm_lead_id: 'v9',
                message: '',
              },
            ],
          }),
        ],
      ]),
    );
    renderWithTheme(<CandidateScreen />);
    fireEvent.press(await screen.findByTestId('candidate-approve'));
    fireEvent.press(screen.getByTestId('allow-unqualified'));
    await act(async () => fireEvent.press(screen.getByTestId('approve-dialog-confirm')));
    expect(callsTo(docs.CrmAppApproveCandidatesDocument)[0]?.[1]).toEqual({
      ids: ['k1'],
      allow_unqualified: true,
    });
    expect(screen.getByTestId('candidate-outcome')).toHaveTextContent(/Added/);
    fireEvent.press(screen.getByTestId('outcome-open-k1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v9' });
  });

  it('rejects with an optional reason, and keeps the dialog open with the reason it failed', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppRejectCandidatesDocument,
          () => {
            throw new Error('Already decided');
          },
        ],
      ]),
    );
    renderWithTheme(<CandidateScreen />);
    fireEvent.press(await screen.findByTestId('candidate-reject'));
    fireEvent.changeText(screen.getByTestId('reject-note'), ' Closed down ');
    await act(async () => fireEvent.press(screen.getByTestId('reject-dialog-confirm')));
    expect(callsTo(docs.CrmAppRejectCandidatesDocument)[0]?.[1]).toEqual({
      ids: ['k1'],
      note: 'Closed down',
    });
    expect(screen.getByTestId('reject-dialog-error')).toHaveTextContent('Already decided');
  });

  it('opens the CRM lead of an added candidate, and says when the candidate is gone', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppLeadCandidateDocument,
          () => ({
            crmLeadCandidate: {
              ...CANDIDATE,
              status: 'ADDED',
              crm_lead_id: 'v9',
              decided_at: '2026-11-26T10:00:00.000Z',
              decided_by: { name: 'Priya' },
              decision_note: 'Looks right',
            },
          }),
        ],
      ]),
    );
    const { unmount } = renderWithTheme(<CandidateScreen />);
    fireEvent.press(await screen.findByTestId('candidate-open-lead'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v9' });
    expect(screen.getByText(/Decided by Priya on/)).toBeOnTheScreen();
    expect(screen.getByText('Looks right')).toBeOnTheScreen();
    expect(screen.queryByTestId('candidate-approve')).toBeNull();
    unmount();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppLeadCandidateDocument, () => ({ crmLeadCandidate: null })],
      ]),
    );
    renderWithTheme(<CandidateScreen />);
    expect(await screen.findByText('This candidate was not found.')).toBeOnTheScreen();
  });
});

/** Pick one of the admin's places from its sheet, once they have been read. */
const choosePlace = async (field: 'city' | 'area', value: string) => {
  fireEvent.press(screen.getByTestId(`discovery-${field}`));
  fireEvent.press(await screen.findByTestId(`discovery-${field}-${value}`));
};

describe('LeadDiscoveryScreen', () => {
  it('refuses a missing city, then starts a discovery and goes back', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppStartDiscoveryDocument,
          () => ({ startCrmLeadDiscovery: { id: 'j9', label: 'Cafes in Pune' } }),
        ],
      ]),
    );
    renderWithTheme(<LeadDiscoveryScreen />);
    await act(async () => fireEvent.press(screen.getByTestId('discovery-start')));
    expect(screen.getByText('Pick the city to search')).toBeOnTheScreen();
    await choosePlace('city', 'Pune');
    // Only the picked city's areas are offered.
    fireEvent.press(screen.getByTestId('discovery-area'));
    expect(screen.queryByTestId('discovery-area-Bandra')).toBeNull();
    fireEvent.press(screen.getByTestId('discovery-area-Baner'));
    fireEvent.changeText(screen.getByTestId('discovery-min-score'), '60.');
    // Half typed: the point stays in the box.
    expect(screen.getByTestId('discovery-min-score')).toHaveProp('value', '60.');
    fireEvent.changeText(screen.getByTestId('discovery-min-score'), '60.5');
    fireEvent.press(screen.getByTestId('discovery-sources-INSTAGRAM'));
    await act(async () => fireEvent.press(screen.getByTestId('discovery-start')));
    expect(callsTo(docs.CrmAppStartDiscoveryDocument)[0]?.[1]).toEqual({
      input: {
        lead_type: 'VENUE_LEAD',
        city: 'Pune',
        locality: 'Baner',
        category: null,
        keywords: null,
        target_count: 20,
        min_score: 60.5,
        sources: ['INSTAGRAM'],
        ai_evidence: true,
      },
    });
    // Back to the list, which names the discovery that started.
    expect(mockNav.navigate).toHaveBeenCalledWith(
      'LeadResearch',
      { startedLabel: 'Cafes in Pune' },
      { pop: true },
    );
  });

  it('refuses a target outside 1–100, and calls out a discovery that is not set up', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppStartDiscoveryDocument,
          () => {
            throw new ApiError('no key', 400, { code: 'NOT_CONFIGURED' });
          },
        ],
      ]),
    );
    renderWithTheme(<LeadDiscoveryScreen />);
    await choosePlace('city', 'Pune');
    fireEvent.changeText(screen.getByTestId('discovery-min-score'), '60.555');
    fireEvent.changeText(screen.getByTestId('discovery-target'), '');
    await act(async () => fireEvent.press(screen.getByTestId('discovery-start')));
    expect(screen.getByTestId('discovery-target-error')).toBeOnTheScreen();
    expect(screen.getByTestId('discovery-min-score-error')).toHaveTextContent(
      'Enter a score from 0 to 100, with at most 2 decimals',
    );
    fireEvent.changeText(screen.getByTestId('discovery-min-score'), '');
    fireEvent.changeText(screen.getByTestId('discovery-target'), '10');
    await act(async () => fireEvent.press(screen.getByTestId('discovery-start')));
    expect(screen.getByTestId('discovery-not-configured')).toBeOnTheScreen();
    expect(screen.getByTestId('discovery-not-configured')).toHaveTextContent(/Serper API key/);
    expect(mockNav.navigate).not.toHaveBeenCalled();
  });
});
