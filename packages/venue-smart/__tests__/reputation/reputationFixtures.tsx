/**
 * The owner's Reviews & ratings suites: the server's answers (typed from the
 * server SDL by q/m), and the tool mounted as a host mounts it, behind the
 * flags given, with every read answered by its operation name.
 */
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartReputation, type GoogleReturn } from '../../src/reputation';
import type { ToolTabControl } from '../../src/pos';
import { makeHost, mountFloor, q, VENUE, type SentOperation } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { appSettings } from '../insights/insightFixtures';

export { m, q, sentAs, serverError, STAY_PENDING, VENUE, type ScriptedResult, type SentOperation } from '../common/floor';

/** Noon in Lucknow on 17 December 2026. */
export const NOW = new Date('2026-12-17T06:30:00.000Z');

export const { REPUTATION, REPUTATION_AI } = VENUE_SMART_FLAGS;

export const settings = (over: Record<string, unknown> = {}) => ({
  venue_id: VENUE,
  google_place_id: 'ChIJabcdefghij',
  ai_enabled: true,
  brand_voice: 'Warm and short',
  reply_style: 'FRIENDLY',
  complaints_enabled: true,
  ...over,
});

export const settingsAnswer = (over: Record<string, unknown> = {}) => q({ venueReputationSettings: settings(over) });

export const status = (over: Record<string, unknown> = {}) => ({
  state: 'CONNECTED',
  oauth_ready: true,
  google_email: 'owner@bluekettle.in',
  location_chosen: true,
  location_title: 'Blue Kettle Indiranagar',
  last_sync_at: '2026-12-16T10:00:00.000Z',
  ...over,
});

export const statusAnswer = (over: Record<string, unknown> = {}) => q({ venueGoogleStatus: status(over) });

export const dashboard = (over: { feedback?: Record<string, unknown>; links?: Record<string, unknown>; google?: Record<string, unknown>; ai_insight?: unknown } = {}) =>
  q({
    venueReputationDashboard: {
      feedback: {
        count: 12,
        average: 4.24,
        distribution: [
          { stars: 5, count: 6 },
          { stars: 4, count: 4 },
          { stars: 1, count: 2 },
        ],
        categories: [
          { category: 'SERVICE', average: 4.5, count: 10 },
          { category: 'CLEANLINESS', average: 3.2, count: 5 },
        ],
        sentiment: { positive_pct: 66.7, neutral_pct: 16.6, negative_pct: 16.7 },
        positive_themes: [{ tag: 'friendly', count: 5 }],
        issues: [{ tag: 'parking', count: 2 }],
        trend: [{ week_start: '2026-12-07', average: 4.1, count: 7 }],
        complaints: { open: 2, in_progress: 1, resolved: 3 },
        improve_categories: ['CLEANLINESS'],
        ...over.feedback,
      },
      links: {
        scans: 40,
        google_clicks: 18,
        feedback_clicks: 9,
        sources: [
          { source: 'TABLE', scans: 30, google_clicks: 12, feedback_clicks: 6 },
          { source: 'POS_RECEIPT', scans: 10, google_clicks: 6, feedback_clicks: 3 },
        ],
        ...over.links,
      },
      google: { state: 'CONNECTED', google_rating: 4.6, google_review_count: 210, metrics_at: '2026-12-15T09:00:00.000Z', ...over.google },
      ai_insight: over.ai_insight === undefined ? null : over.ai_insight,
    },
  });

export const review = (over: Record<string, unknown> = {}) => ({
  name: 'accounts/1/locations/2/reviews/r1',
  reviewer: 'Meera',
  rating: 5,
  comment: 'Lovely chai',
  created_at: '2026-12-10T10:00:00.000Z',
  reply: '',
  reply_pending: false,
  ...over,
});

export const reviewsAnswer = (reviews: Record<string, unknown>[] = [review()], next: string | null = null) =>
  q({ venueGoogleReviews: { reviews, next_page_token: next } });

export const reply = (over: Record<string, unknown> = {}) => ({
  id: 'reply-1',
  review_name: 'accounts/1/locations/2/reviews/r1',
  text: 'Thank you, Meera!',
  ai_drafted: true,
  status: 'PENDING_APPROVAL',
  publish_error: '',
  created_at: '2026-12-16T08:00:00.000Z',
  ...over,
});

export const feedback = (over: Record<string, unknown> = {}) => ({
  id: 'fb-1',
  overall: 2,
  categories: [{ category: 'SERVICE', rating: 2 }],
  comment: 'Waited long',
  tags: ['slow', 'parking'],
  follow_up_consent: true,
  customer_name: 'Ravi',
  created_at: '2026-12-12T12:00:00.000Z',
  complaint: {
    status: 'OPEN',
    assignee: '',
    notes: [
      { text: 'Called the guest', by: 'Asha', at: '2026-12-13T10:00:00.000Z' },
      { text: 'Waiting to hear back', by: '', at: null },
    ],
  },
  ...over,
});

export const feedbackAnswer = (items: Record<string, unknown>[] = [feedback()], total = items.length, page = 1) =>
  q({ venueOwnerFeedback: { items, total, page, page_size: 20 } });

export const ALL_FLAGS: VenueSmartFlagKey[] = [REPUTATION, REPUTATION_AI];

interface MountOptions {
  answers?: Record<string, ScriptedAnswer>;
  flags?: VenueSmartFlagKey[];
  sent?: SentOperation[];
  sectionTab?: ToolTabControl;
  googleReturn?: GoogleReturn;
}

/** The tool for the venue, every read answered by name: the settings and the Google status are in unless a test says otherwise. */
export function mountReputation({ answers = {}, flags = ALL_FLAGS, sent = [], sectionTab, googleReturn }: MountOptions = {}) {
  const host = makeHost();
  const view = mountFloor(<VenueSmartReputation venueId={VENUE} {...host} sectionTab={sectionTab} googleReturn={googleReturn} />, {
    flags,
    sent,
    answers: { PublicAppSettings: appSettings, VenueReputationSettings: settingsAnswer(), VenueReputationGoogleStatus: statusAnswer(), ...answers },
  });
  return { ...view, host };
}
