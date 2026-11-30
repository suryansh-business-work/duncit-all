import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import IntelligenceTab from '../../src/pages/social-accounts-page/intelligence/IntelligenceTab';
import { SOCIAL_INTEL_HEALTH, SOCIAL_INTEL_SETTINGS, SOCIAL_PROFILE_INTELLIGENCE } from '../../src/pages/social-accounts-page/intelligence/intelligence.queries';

const session = vi.hoisted(() => ({ roles: ['MARKETING_EDITOR'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: session.roles } }),
}));

/**
 * Marketing › Social › Social Intelligence: a profile looked up and analysed,
 * posts filtered by the server, and — for a manager — the connection's health,
 * a Business Discovery test and the settings.
 */

const post = (id: string, role: string, excerpt: string) => ({
  media_id: id,
  permalink: `https://www.instagram.com/p/${id}/`,
  timestamp: '2026-11-27T10:00:00.000Z',
  media_type: 'REELS',
  excerpt,
  hashtags: ['lucknowtheatre'],
  event: role !== 'GENERAL',
  role,
  role_cues: role === 'ORGANIZER' ? ['join us'] : [],
  timing: 'UPCOMING',
  city_match: true,
  like_count: 120,
  comments_count: null,
});

const intel = (over: Record<string, unknown> = {}) => ({
  username: 'lucknowtheatre',
  status: 'OK',
  fetched_at: '2026-11-29T07:00:00.000Z',
  from_cache: false,
  stale: false,
  fields_unavailable: [],
  via_account: { handle: 'duncit', provider: 'FACEBOOK' },
  profile: { username: 'lucknowtheatre', name: 'Lucknow Theatre', biography: 'Plays and workshops in Lucknow', website: '', followers: 2939, follows: 310, media_count: 593 },
  diagnostics: [],
  engagement: { sample_size: 25, with_likes: 25, avg_likes: 110, avg_comments: 9, median_likes: 100, median_comments: 8, engagement_rate_pct: 4.05, posts_last_30_days: 9, posts_last_90_days: 22, posts_per_week: 2.1, days_since_last_post: 2, consistency: 'REGULAR', anomalies: [] },
  totals: { posts: 25, event_posts: 12, organizer_event_posts: 7, ticketed_organizer_posts: 4, promotion_posts: 3, collaboration_posts: 1, city_posts: 20 },
  findings: [{ signal: 'OWN_EVENTS', status: 'FOUND', kind: 'INFERENCE', summary: '7 of the last 25 posts announce events the account itself organised.', source_urls: ['https://www.instagram.com/p/own1/'] }],
  post_total: 2,
  post_page: 1,
  post_page_size: 10,
  posts: [post('own1', 'ORGANIZER', 'Join us for our play this Saturday!'), post('promo1', 'PROMOTION', 'Go watch the play hosted by @natya_lko')],
  ...over,
});

const lookupVars = (over: Record<string, unknown> = {}) => ({ username: 'lucknowtheatre', city: 'Lucknow', area: null, refresh: false, post_filter: 'ALL', post_page: 1, post_page_size: 10, ...over });
const lookupMock = (vars: Record<string, unknown>, value: Record<string, unknown>): MockedResponse => ({
  request: { query: SOCIAL_PROFILE_INTELLIGENCE, variables: vars },
  result: { data: { marketingSocialProfileIntelligence: value } },
});

const health = {
  reader_account_id: 'a1',
  accounts: [{ id: 'a1', platform: 'INSTAGRAM', provider: 'FACEBOOK', handle: 'duncit', name: 'Duncit', status: 'CONNECTED', health_ok: true, health_message: '', health_checked_at: null, token_expires_at: null, missing_permissions: ['instagram_manage_insights'], scopes_known: true, reads_profiles: true }],
  days: [],
  requests: 40,
  ok: 36,
  not_readable: 2,
  cache_hits: 12,
  errors: [{ code: 'RATE_LIMITED', count: 2 }],
  success_rate_pct: 95,
  hourly_budget: 150,
  used_this_hour: 3,
  breaker_open: false,
  breaker_open_until: null,
  snapshots: 18,
};
const settings = { media_sample: 25, cache_hours: 12, hourly_request_budget: 150, anomaly_rate_pct: 20, evidence_valid_days: 30, booking_domains: ['bookmyshow.com'], event_terms: ['workshop'] };

const lookUp = (username: string, city = '') => {
  fireEvent.change(screen.getByTestId('social-intel-username'), { target: { value: username } });
  if (city) fireEvent.change(screen.getByTestId('social-intel-city'), { target: { value: city } });
  fireEvent.click(screen.getByTestId('social-intel-lookup'));
};

describe('IntelligenceTab', () => {
  it('looks a profile up, shows its figures, findings and analysed posts, and filters them on the server', async () => {
    session.roles = ['MARKETING_EDITOR'];
    renderWithProviders(<IntelligenceTab />, {
      mocks: [lookupMock(lookupVars(), intel()), lookupMock(lookupVars({ post_filter: 'OWN_EVENTS' }), intel({ post_total: 1, posts: [post('own1', 'ORGANIZER', 'Join us for our play this Saturday!')] }))],
    });
    lookUp('lucknowtheatre', 'Lucknow');

    const profile = await screen.findByTestId('social-intel-profile');
    expect(profile).toHaveTextContent('Lucknow Theatre (@lucknowtheatre)');
    expect(screen.getByTestId('social-intel-status')).toHaveTextContent('Read');
    expect(screen.getByTestId('social-intel-figure-followers')).toHaveTextContent('2939');
    expect(screen.getByTestId('social-intel-figure-rate')).toHaveTextContent('4.05%');
    expect(screen.getByTestId('social-intel-finding-OWN_EVENTS')).toHaveTextContent('Own events');
    expect(screen.getByTestId('social-intel-post-own1')).toHaveTextContent('Own event');
    expect(screen.getByTestId('social-intel-post-promo1')).toHaveTextContent('Someone else’s event');
    expect(within(screen.getByTestId('social-intel-post-own1')).getByText('120 likes · — comments')).toBeInTheDocument();
    // Health and settings are a manager's.
    expect(screen.queryByTestId('social-intel-health')).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Show' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Its own events' }));
    await waitFor(() => expect(screen.queryByTestId('social-intel-post-promo1')).not.toBeInTheDocument());
    expect(screen.getByText('Recent posts (1)')).toBeInTheDocument();
  });

  it('explains a profile Meta does not return, without calling it fake', async () => {
    session.roles = ['MARKETING_EDITOR'];
    const diagnostic = { code: 'UNVERIFIABLE_PROFILE', message: 'Meta does not return this username — this alone does not mean the profile is fake.', meta_code: 110, meta_subcode: 2207013, trace_id: 'T1', retryable: false };
    renderWithProviders(<IntelligenceTab />, {
      mocks: [lookupMock(lookupVars({ username: 'someone', city: null }), intel({ username: 'someone', status: 'NOT_READABLE', profile: null, engagement: null, totals: null, findings: [], posts: [], post_total: 0, diagnostics: [diagnostic] }))],
    });
    lookUp('someone');
    expect(await screen.findByTestId('social-intel-status')).toHaveTextContent('Not readable');
    expect(screen.getByTestId('social-intel-diagnostic-UNVERIFIABLE_PROFILE')).toHaveTextContent('does not mean the profile is fake. (Meta request T1)');
    expect(screen.queryByTestId('social-intel-posts')).not.toBeInTheDocument();
  });

  it('shows a manager the connection’s health and settings, and tests Business Discovery on the reading account', async () => {
    session.roles = ['MARKETING_MANAGER'];
    renderWithProviders(<IntelligenceTab />, {
      mocks: [
        { request: { query: SOCIAL_INTEL_HEALTH, variables: { days: 7 } }, result: { data: { marketingSocialIntelHealth: health } } },
        { request: { query: SOCIAL_INTEL_SETTINGS }, result: { data: { marketingSocialIntelSettings: settings } } },
        lookupMock(lookupVars({ username: 'duncit', city: null, refresh: true }), intel({ username: 'duncit', profile: { ...intel().profile, username: 'duncit', name: 'Duncit' } })),
      ],
    });
    const panel = await screen.findByTestId('social-intel-health');
    expect(within(panel).getByTestId('social-intel-account-a1')).toHaveTextContent('Reads profiles');
    expect(within(panel).getByText(/Missing for Business Discovery: instagram_manage_insights/)).toBeInTheDocument();
    expect(within(panel).getByTestId('social-intel-kpi-success')).toHaveTextContent('95%');
    expect(within(panel).getByTestId('social-intel-kpi-budget')).toHaveTextContent('3 / 150');
    expect(within(panel).getByTestId('social-intel-errors')).toHaveTextContent('RATE_LIMITED: 2');
    expect(await screen.findByTestId('social-intel-settings-form')).toBeInTheDocument();

    fireEvent.click(within(panel).getByTestId('social-intel-test'));
    expect(await screen.findByText('Duncit (@duncit)')).toBeInTheDocument();
  });
});
