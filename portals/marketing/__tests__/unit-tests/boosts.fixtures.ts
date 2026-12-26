import type { SocialBoost, SocialBoostSetup, SocialBoostablePost } from '@duncit/gql-types';

export const boost = (over: Partial<SocialBoost> = {}): SocialBoost =>
  ({
    __typename: 'SocialBoost',
    id: 'b1',
    account_name: 'duncit._',
    permalink: 'https://www.instagram.com/p/abc/',
    caption: 'Earn with Duncit',
    goal: 'REACH',
    link_url: '',
    daily_budget: 150,
    days: 3,
    total_budget: 450,
    currency: 'INR',
    city_names: 'Ghaziabad',
    age_min: 18,
    age_max: 45,
    status: 'PAUSED',
    error: '',
    created_at: '2026-12-26T10:00:00.000Z',
    activated_at: null,
    end_at: null,
    delivery_status: '',
    read_at: null,
    read_error: '',
    spend: 0,
    impressions: 0,
    reach: 0,
    link_clicks: 0,
    frequency: 0,
    verdict: 'NOT_STARTED',
    reasons: [],
    suggestions: [],
    segments: [],
    ...over,
  }) as SocialBoost;

export const setup = (over: Partial<SocialBoostSetup> = {}): SocialBoostSetup =>
  ({
    __typename: 'SocialBoostSetup',
    configured: true,
    has_account: true,
    currency: 'INR',
    daily_cap: 200,
    committed: 0,
    error: '',
    ...over,
  }) as SocialBoostSetup;

export const boostablePost = (over: Partial<SocialBoostablePost> = {}): SocialBoostablePost =>
  ({
    __typename: 'SocialBoostablePost',
    account_id: 'acc1',
    account_name: 'duncit._',
    media_id: 'm1',
    caption: 'Earn with Duncit',
    permalink: 'https://www.instagram.com/p/abc/',
    published_at: '2026-12-26T10:00:00.000Z',
    ...over,
  }) as SocialBoostablePost;

export const CITY = { __typename: 'SocialBoostCity', key: '101', name: 'Ghaziabad', region: 'Uttar Pradesh' } as const;
