import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import {
  ACKNOWLEDGE_SOCIAL_CAMPAIGN_DELETIONS,
  REFRESH_SOCIAL_CAMPAIGN_INSIGHTS,
  SAVE_SOCIAL_CAMPAIGN,
  SOCIAL_CAMPAIGN,
  SOCIAL_CAMPAIGN_DELETED,
  SOCIAL_CAMPAIGN_INSIGHTS,
  SOCIAL_CAMPAIGN_NETWORKS,
  SOCIAL_POD_POST,
  SOCIAL_REEL,
  SOCIAL_REELS,
  type PodSource,
  type ReelChoice,
  type ReelSource,
  type SocialCampaignAccount,
  type SocialCampaignContent,
  type SocialCampaignDeleted,
  type SocialCampaignFigure,
  type SocialCampaignInsights,
  type SocialCampaignLink,
  type SocialCampaignNetwork,
  type SocialCampaignPost,
  type SocialCampaignPostInsights,
  type SocialCampaignSource,
  type SocialCampaignTrendPoint,
  type SocialMetric,
  type SocialMetricGap,
} from '../../src/pages/campaigns/social/queries';
import type { CampaignRow } from '../../src/pages/campaigns/queries';
import { POD_PROMO_CANDIDATES, type PodPromoCandidate } from '../../src/pages/pod-promos-page/queries';
import { SOCIAL_IDEAS, type SocialIdea } from '../../src/pages/social-accounts-page/publish.queries';
import { SOCIAL_SETUP, type SocialAccount } from '../../src/pages/social-accounts-page/queries';
import { answer, campaignActionMock, makePostCampaign, typed, typedList, type CampaignMockOptions } from './campaigns.mock';
import { gqlSocialScheduledPost, makeSocialAccount, makeSocialPublishTarget, makeSocialScheduledPost } from './social.mock';

/** Campaigns of posts: what the six networks' wizard and pages read, and what they are answered. */

export const IMAGE = { url: 'https://ik.imagekit.io/duncit/run.jpg', type: 'IMAGE' as const };
export const VIDEO = { url: 'https://ik.imagekit.io/duncit/run.mp4', type: 'VIDEO' as const };

export const instagramAccount = (over: Partial<SocialAccount> = {}): SocialAccount =>
  makeSocialAccount({ id: 'ig1', provider: 'INSTAGRAM', platform: 'INSTAGRAM', name: 'Duncit India', handle: '@duncit.in', followers: 8000, ...over });

export const makeSocialPost = (over: Partial<SocialCampaignPost> = {}): SocialCampaignPost => ({
  ...makeSocialScheduledPost({
    id: 'p1',
    text: 'Join us at https://duncit.com/pods/run',
    media: [IMAGE],
    media_url: IMAGE.url,
    media_type: 'IMAGE',
    status: 'DRAFT',
    scheduled_at: null,
    targets: [makeSocialPublishTarget({ account_id: 'ig1', account_name: 'Duncit India', platform: 'INSTAGRAM' })],
  }),
  reel_project_id: null,
  pod_id: null,
  ...over,
});

export const makeSocialContent = (over: Partial<SocialCampaignContent> = {}): SocialCampaignContent => ({
  goal: 'More bookings in Pune',
  account_ids: ['ig1'],
  needs_approval: false,
  plan: [{ post_id: 'p1', scheduled_at: null }],
  posts: [makeSocialPost()],
  ...over,
});

export const makeSocialSource = (campaign: Partial<SocialCampaignSource['campaign']> = {}, social: Partial<SocialCampaignContent> | null = {}): SocialCampaignSource => ({
  campaign: { id: 's1', name: 'Weekend reels', description: 'For runners', state: 'DRAFT', scheduled_at: null, ...campaign },
  social: social && makeSocialContent(social),
});

/* ── What the networks say ──────────────────────────────────────── */

export const figure = (metric: SocialMetric, value: number, posts = 1): SocialCampaignFigure => ({ metric, value, gap: null, why: '', posts });
export const noFigure = (metric: SocialMetric, gap: SocialMetricGap, why: string): SocialCampaignFigure => ({ metric, value: null, gap, why, posts: 0 });

export const NO_SAVES = 'The connection was not given instagram_manage_insights. Reconnect the account.';

export const makePostInsights = (over: Partial<SocialCampaignPostInsights> = {}): SocialCampaignPostInsights => ({
  post_id: 'p1',
  account_id: 'ig1',
  account_name: 'Duncit India',
  text: 'Join us',
  permalink: 'https://instagram.com/p/1',
  published_at: '2026-11-20T04:30:00.000Z',
  last_seen_at: '2026-11-22T04:25:00.000Z',
  deleted_at: null,
  deletion_acknowledged_at: null,
  engagement_rate: 4.2,
  figures: [figure('VIEWS', 12400), figure('REACH', 9000), noFigure('SAVES', 'MISSING_PERMISSION', NO_SAVES), noFigure('POST_CLICKS', 'NOT_SUPPORTED', 'Instagram does not count this here.')],
  ...over,
});

export const makeTrendPoint = (over: Partial<SocialCampaignTrendPoint> = {}): SocialCampaignTrendPoint => ({
  day: '2026-11-20',
  views: 8000,
  reach: 6000,
  engagement: 300,
  likes: 250,
  comments: 30,
  shares: 15,
  saves: null,
  clicks: 40,
  visitors: 35,
  followers: 8010,
  ...over,
});

export const makeSocialLink = (over: Partial<SocialCampaignLink> = {}): SocialCampaignLink => ({
  short_link_id: 'l1',
  url: 'https://duncit.com/pods/run',
  short_url: 'https://duncit.com/abc1234',
  clicks: 402,
  people: 310,
  signups: 20,
  pod_views: 250,
  checkouts: 30,
  bookings: 12,
  payments: 11,
  revenue: 5988,
  last_at: '2026-11-22T04:30:00.000Z',
  ...over,
});

export const makeInsightsAccount = (over: Partial<SocialCampaignAccount> = {}): SocialCampaignAccount => ({
  account_id: 'ig1',
  name: 'Duncit India',
  handle: '@duncit.in',
  status: 'CONNECTED',
  followers: 8120,
  followers_at_launch: 8000,
  followers_gained: 120,
  figures: [figure('REACH', 15000), noFigure('PROFILE_VISITS', 'NOT_YET', 'Instagram has not reported this yet.')],
  ...over,
});

export const makeInsights = (over: Partial<SocialCampaignInsights> = {}): SocialCampaignInsights => ({
  id: 'p1',
  channel: 'INSTAGRAM',
  read_at: '2026-11-22T04:30:00.000Z',
  reading: false,
  next_read_at: '2099-11-22T10:30:00.000Z',
  engagement_rate: 4.2,
  figures: [
    figure('VIEWS', 20100),
    figure('REACH', 12400),
    figure('WATCH_TIME_S', 7320),
    noFigure('SAVES', 'MISSING_PERMISSION', NO_SAVES),
    noFigure('FOLLOWS', 'MISSING_PERMISSION', NO_SAVES),
    noFigure('POST_CLICKS', 'NOT_SUPPORTED', 'Instagram does not count this here.'),
  ],
  posts: [makePostInsights()],
  trend: [makeTrendPoint(), makeTrendPoint({ day: '2026-11-21', views: 12100, reach: null, saves: null, clicks: 12, followers: null })],
  links: [makeSocialLink()],
  link_totals: { clicks: 402, people: 310, conversions: 43, revenue: 5988, read_at: '2026-11-22T04:30:00.000Z' },
  accounts: [makeInsightsAccount()],
  sentiment: { positive: 18, neutral: 5, negative: 2, flagged: 1, pending: 3 },
  ...over,
});

export const makeNetwork = (over: Partial<SocialCampaignNetwork> = {}): SocialCampaignNetwork => ({ channel: 'INSTAGRAM', category: 'SOCIAL_INSTAGRAM', missing: [], ...over });

/* ── As the server sends them ───────────────────────────────────── */

const typedFigures = (figures: readonly SocialCampaignFigure[]) => typedList('SocialCampaignFigure', figures);

const typedInsights = (insights: SocialCampaignInsights) => ({
  ...typed('SocialCampaignInsights', insights),
  figures: typedFigures(insights.figures),
  posts: insights.posts.map((post) => ({ ...typed('SocialCampaignPostInsights', post), figures: typedFigures(post.figures) })),
  trend: typedList('SocialCampaignTrendPoint', insights.trend),
  links: typedList('SocialCampaignLink', insights.links),
  link_totals: typed('SocialCampaignLinkTotals', insights.link_totals),
  accounts: insights.accounts.map((account) => ({ ...typed('SocialCampaignAccount', account), figures: typedFigures(account.figures) })),
  sentiment: typed('SocialSentimentSummary', insights.sentiment),
});

/* ── Answers ────────────────────────────────────────────────────── */

export const socialCampaignMock = (source: SocialCampaignSource = makeSocialSource(), options?: CampaignMockOptions) =>
  answer(
    SOCIAL_CAMPAIGN,
    {
      campaignDetail: {
        __typename: 'CampaignDetail',
        campaign: typed('Campaign', source.campaign),
        social: source.social && { ...typed('SocialCampaignContent', source.social), plan: typedList('SocialCampaignPlan', source.social.plan), posts: source.social.posts.map(gqlSocialScheduledPost) },
      },
    },
    options,
  );

export const saveSocialCampaignMock = (campaign: CampaignRow = makePostCampaign({ id: 's9' }), options?: CampaignMockOptions) =>
  campaignActionMock(SAVE_SOCIAL_CAMPAIGN, 'saveSocialCampaign', campaign, options);

/** A save the server refuses, with whatever it names beside its reason. */
export const refusedSaveMock = (message: string, extensions: Record<string, unknown>, times = 1): MockedResponse => ({
  request: { query: SAVE_SOCIAL_CAMPAIGN, variables: () => true },
  result: { errors: [new GraphQLError(message, { extensions })] },
  maxUsageCount: times,
});

export const networksMock = (networks: SocialCampaignNetwork[] = [makeNetwork()], options?: CampaignMockOptions) =>
  answer(
    SOCIAL_CAMPAIGN_NETWORKS,
    { socialCampaignNetworks: networks.map((network) => ({ ...typed('SocialCampaignNetwork', network), missing: typedList('SocialCampaignFix', network.missing) })) },
    options,
  );

export const insightsMock = (insights: SocialCampaignInsights = makeInsights(), options?: CampaignMockOptions) =>
  answer(SOCIAL_CAMPAIGN_INSIGHTS, { socialCampaignInsights: typedInsights(insights) }, options);

export const refreshInsightsMock = (insights: SocialCampaignInsights = makeInsights(), options?: CampaignMockOptions) =>
  answer(REFRESH_SOCIAL_CAMPAIGN_INSIGHTS, { refreshSocialCampaignInsights: typedInsights(insights) }, options);

export const acknowledgeMock = (insights: SocialCampaignInsights = makeInsights(), options?: CampaignMockOptions) =>
  answer(ACKNOWLEDGE_SOCIAL_CAMPAIGN_DELETIONS, { acknowledgeSocialCampaignDeletions: typedInsights(insights) }, options);

export const deletedPostsMock = (deleted: SocialCampaignDeleted[] = [], options?: CampaignMockOptions) =>
  answer(SOCIAL_CAMPAIGN_DELETED, { socialCampaignDeletedPosts: typedList('SocialCampaignDeletedPosts', deleted) }, options);

export const socialSetupMock = (accounts: SocialAccount[] = [instagramAccount()], options?: CampaignMockOptions) =>
  answer(SOCIAL_SETUP, { socialProviders: [], socialAccounts: typedList('SocialAccount', accounts) }, options);

export const ideasMock = (ideas: SocialIdea[], options?: CampaignMockOptions) => answer(SOCIAL_IDEAS, { socialIdeas: typedList('SocialIdea', ideas) }, options);

export const reelsMock = (reels: ReelChoice[], options?: CampaignMockOptions) => answer(SOCIAL_REELS, { reelProjects: typedList('ReelProject', reels) }, options);

export const reelMock = (reel: ReelSource | null, options?: CampaignMockOptions) =>
  answer(SOCIAL_REEL, { reelProject: reel && { ...typed('ReelProject', reel), variants: typedList('ReelVariant', reel.variants) } }, options);

export const podsMock = (pods: PodPromoCandidate[], options?: CampaignMockOptions) => answer(POD_PROMO_CANDIDATES, { podPromoCandidates: typedList('PodPromoCandidate', pods) }, options);

export const podPostMock = (pod: PodSource, options?: CampaignMockOptions) =>
  answer(SOCIAL_POD_POST, { previewPodPromo: { ...typed('PodPromoPreview', pod), slides: pod.slides.map((slide) => typed('PodBannerSlide', { kind: 'COVER', ...slide })) } }, options);
