import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Lead } from '@/features/leads/useLead';
import * as docs from '@/graphql/leadTabs';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadQualityTab } from '../lead/tabs/LeadQualityTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: jest.fn(),
}));

/**
 * Lead Quality V2 in the Duncit CRM app, as on the portal: deep verification
 * and its Instagram findings, diagnostics that keep API trouble apart from
 * the lead, evidence provenance and a preview that saves nothing.
 */

const request = gqlRequest as jest.Mock;
const lead: Lead = {
  id: 'v1',
  name: 'Grand Hall',
  city: 'Pune',
  lead_status: 'New',
  priority: 'Low',
  assigned_to: null,
  next_follow_up_date: null,
  contacts: [],
  activity_log: [],
};

const item = (key: string, name: string, status: string, auto_check: string) => ({
  key,
  name,
  points: 20,
  earned: status === 'VERIFIED' ? 20 : 0,
  status,
  mandatory: false,
  auto_check,
  threshold: null,
  guidance: null,
});

const base = {
  scored_version: 3,
  published_version: 3,
  stale: false,
  scored_at: '2026-11-20T10:00:00.000Z',
  completeness_pct: 50,
  intel_checked_at: null,
  diagnostics: [] as { code: string; message: string; retryable: boolean }[],
  findings: [] as Record<string, unknown>[],
  result: {
    score: 70,
    max_score: 100,
    classification_label: 'Good',
    tone: 'warning',
    qualification: 'PENDING_VERIFICATION',
    verification: 'IN_PROGRESS',
    min_qualification_score: 60,
    potential_score: 90,
    verified_items: 1,
    pending_items: 1,
    failed_items: 0,
    gates: [],
    criteria: [
      {
        key: 'presence',
        name: 'Online presence',
        max: 40,
        earned: 20,
        status: 'PARTIAL',
        mandatory: false,
        items: [
          item('presence.ig', 'IG profile', 'VERIFIED', 'INSTAGRAM_BUSINESS_PROFILE'),
          item('presence.events', 'Own events', 'PENDING', 'INSTAGRAM_EVENT_POSTS'),
        ],
      },
    ],
  },
  evidence: [
    {
      item_key: 'presence.ig',
      status: 'VERIFIED',
      evidence: '@grandhall is a readable business account',
      source_url: 'https://www.instagram.com/grandhall/',
      notes: '',
      via: 'SYSTEM',
      decided_at: '2026-11-19T10:00:00.000Z',
      actor: { name: 'System' },
      provider: 'INSTAGRAM_BUSINESS_DISCOVERY',
      method: 'API_METRIC',
      confidence: 'HIGH',
      sources: ['https://www.instagram.com/grandhall/', 'https://www.instagram.com/p/second/'],
      source_published_at: null,
      expires_at: '2020-01-01T00:00:00.000Z',
      conflict: 'The automatic check now says FAILED: not readable',
    },
  ],
};

const ownEvents = {
  signal: 'OWN_EVENTS',
  status: 'FOUND',
  kind: 'INFERENCE',
  summary: '3 of the last 25 posts announce own events.',
  source_urls: ['https://www.instagram.com/reel/own1/'],
  confidence: 'MEDIUM',
};

const preview = (over: Record<string, unknown> = {}) => ({
  lead_id: 'v1',
  config_version: 3,
  uses_draft: false,
  score_delta: 20,
  before: {
    score: 70,
    classification_label: 'Good',
    qualification: 'PENDING_VERIFICATION',
    potential_score: 90,
  },
  after: {
    score: 90,
    classification_label: 'Excellent',
    qualification: 'QUALIFIED',
    potential_score: 90,
  },
  changes: [
    {
      item_key: 'presence.events',
      name: 'Own events',
      points: 20,
      status_before: 'PENDING',
      status_after: 'VERIFIED',
      evidence: '3 own event posts',
      source_url: 'https://www.instagram.com/reel/own1/',
    },
  ],
  skipped_checks: [],
  diagnostics: [],
  ...over,
});

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (details: typeof base, overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppLeadQualityDocument) return { crmLeadQuality: details };
    if (doc === docs.CrmAppLeadQualityHistoryDocument) return { crmLeadQualityHistory: [] };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const renderTab = () =>
  renderWithTheme(<LeadQualityTab kind="VENUE_LEAD" id="v1" lead={lead} onChanged={jest.fn()} />);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('LeadQualityTab — Lead Quality V2', () => {
  it('runs a deep verification and shows the Instagram findings it kept', async () => {
    serve(
      base,
      new Map<unknown, Handler>([
        [
          docs.CrmAppRecalculateLeadQualityDocument,
          () => ({
            recalculateCrmLeadQuality: {
              skipped_checks: [],
              details: { ...base, findings: [ownEvents] },
            },
          }),
        ],
      ]),
    );
    renderTab();
    expect(
      await screen.findByText('Run a deep verification to read the lead’s Instagram.'),
    ).toBeOnTheScreen();
    const deep = await screen.findByTestId('lead-quality-deep');
    await act(async () => fireEvent.press(deep));
    expect(callsTo(docs.CrmAppRecalculateLeadQualityDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
      external: true,
      deep: true,
    });
    const own = await screen.findByTestId('lead-quality-finding-OWN_EVENTS');
    expect(own).toHaveTextContent(/Own events/);
    expect(own).toHaveTextContent(/Found/);
    expect(own).toHaveTextContent(/3 of the last 25 posts announce own events\./);
  });

  it('keeps API trouble apart from what the last check noticed about the evidence', async () => {
    serve({
      ...base,
      diagnostics: [
        { code: 'TOKEN_EXPIRED', message: 'Reconnect it.', retryable: false },
        { code: 'UNVERIFIABLE_PROFILE', message: 'Meta does not return it.', retryable: false },
      ],
    });
    renderTab();
    const api = await screen.findByTestId('lead-quality-diagnostics-api');
    expect(api).toHaveTextContent(/Instagram could not be read — this says nothing about the lead/);
    expect(api).toHaveTextContent(
      /The connected Instagram account needs reconnecting — Reconnect it\./,
    );
    expect(screen.getByTestId('lead-quality-diagnostics-evidence')).toHaveTextContent(
      /not proof it is fake — Meta does not return it\./,
    );
    expect(screen.getByTestId('lead-quality-completeness')).toHaveTextContent(
      '50% of the items decided',
    );
  });

  it('shows how evidence was reached, that it is out of date, its further sources and a disagreeing check', async () => {
    serve(base);
    renderTab();
    const toggle = await screen.findByTestId('lead-quality-toggle-presence');
    fireEvent.press(toggle);
    expect(await screen.findByText('Figure from the API · High confidence')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-quality-freshness-presence.ig')).toHaveTextContent(
      /^Out of date since /,
    );
    expect(screen.getByText('https://www.instagram.com/p/second/')).toBeOnTheScreen();
    expect(screen.getByTestId('lead-quality-conflict-presence.ig')).toHaveTextContent(
      'An automatic check disagrees — The automatic check now says FAILED: not readable',
    );
  });

  it('previews a recheck without saving it, and again with the draft scoring model', async () => {
    serve(
      base,
      new Map<unknown, Handler>([
        [
          docs.CrmAppPreviewLeadQualityDocument,
          (vars) => ({
            previewCrmLeadQuality: vars.use_draft
              ? preview({ uses_draft: true, score_delta: 0, changes: [] })
              : preview(),
          }),
        ],
      ]),
    );
    renderTab();
    const open = await screen.findByTestId('lead-quality-preview');
    await act(async () => fireEvent.press(open));
    const result = await screen.findByTestId('lead-quality-preview-result');
    expect(result).toHaveTextContent(/Score 70 → 90 \(\+20\)/);
    expect(screen.getByTestId('lead-quality-preview-change-presence.events')).toHaveTextContent(
      /Own events: Pending → Verified/,
    );
    expect(callsTo(docs.CrmAppPreviewLeadQualityDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
      external: false,
      use_draft: false,
    });

    const draft = screen.getByTestId('lead-quality-preview-draft');
    await act(async () => fireEvent.press(draft));
    expect(await screen.findByText('Nothing would change.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppPreviewLeadQualityDocument)[1]?.[1]).toMatchObject({
      use_draft: true,
    });
    // A preview never saves: no recalculation or evidence write went out.
    expect(callsTo(docs.CrmAppRecalculateLeadQualityDocument)).toHaveLength(0);
    expect(callsTo(docs.CrmAppRecordLeadEvidenceDocument)).toHaveLength(0);
  });

  it('says why a preview could not be worked out', async () => {
    serve(
      base,
      new Map<unknown, Handler>([
        [docs.CrmAppPreviewLeadQualityDocument, () => Promise.reject(new Error('Lead not found'))],
      ]),
    );
    renderTab();
    const open = await screen.findByTestId('lead-quality-preview');
    await act(async () => fireEvent.press(open));
    expect(await screen.findByTestId('lead-quality-preview-error')).toHaveTextContent(
      'The preview could not be worked out: Lead not found',
    );
  });
});
