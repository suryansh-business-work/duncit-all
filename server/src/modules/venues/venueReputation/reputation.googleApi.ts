import { outboundFetch } from '@utils/outboundFetch';

/**
 * The few Google Business Profile calls the module makes, each with the
 * owner's own access token. No call here stores anything.
 *
 * Google answers 403 until it has approved this Google Cloud project for the
 * Business Profile APIs; that is told apart from a revoked sign-in (401 /
 * invalid_grant) so the screen can say which one it is.
 */

const ACCOUNTS = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const INFO = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const V4 = 'https://mybusiness.googleapis.com/v4';
const TIMEOUT_MS = 15_000;

export type GoogleFailureKind = 'AUTH' | 'ACCESS' | 'NOT_FOUND' | 'FAILED';

export class GoogleBusinessError extends Error {
  constructor(
    readonly kind: GoogleFailureKind,
    message: string
  ) {
    super(message);
    this.name = 'GoogleBusinessError';
  }
}

/**
 * Until Google approves the project for the Business Profile APIs their quota is 0, and Google can
 * answer 429 with `quota_limit_value: "0"` instead of 403. That is access pending, not a rate limit.
 */
function isZeroQuota(body: string): boolean {
  try {
    const details = (JSON.parse(body) as { error?: { details?: { metadata?: { quota_limit_value?: string } }[] } }).error?.details;
    return Array.isArray(details) && details.some((detail) => detail?.metadata?.quota_limit_value === '0');
  } catch {
    return false;
  }
}

/** Sorts a Google answer into what the screen can act on. */
export function failureKind(status: number, body: string): GoogleFailureKind {
  if (status === 401 || /invalid_grant|UNAUTHENTICATED/i.test(body)) return 'AUTH';
  if (status === 404) return 'NOT_FOUND';
  if (status === 403) return 'ACCESS';
  if (status === 429 && isZeroQuota(body)) return 'ACCESS';
  return 'FAILED';
}

async function call<T>(token: string, url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await outboundFetch('Google Business Profile', url, {
    method: init.method ?? 'GET',
    headers: { authorization: `Bearer ${token}`, ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) {
    const kind = failureKind(res.status, text);
    let message = `Google answered ${res.status}`;
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message || message;
    } catch {
      // A non-JSON error page: the status says enough.
    }
    throw new GoogleBusinessError(kind, message.slice(0, 500));
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export interface GoogleLocation {
  account_name: string;
  location_name: string;
  title: string;
  place_id: string;
  verified: boolean;
  address: string;
}

interface RawLocation {
  name: string;
  title?: string;
  metadata?: { placeId?: string; hasVoiceOfMerchant?: boolean };
  storefrontAddress?: { addressLines?: string[]; locality?: string };
}

/** Every location the signed-in Google account manages, across its accounts. */
export async function listLocations(token: string): Promise<GoogleLocation[]> {
  const { accounts = [] } = await call<{ accounts?: Array<{ name: string }> }>(token, ACCOUNTS);
  const all: GoogleLocation[] = [];
  for (const account of accounts.slice(0, 20)) {
    const query = new URLSearchParams({ readMask: 'name,title,metadata,storefrontAddress', pageSize: '100' });
    const { locations = [] } = await call<{ locations?: RawLocation[] }>(token, `${INFO}/${account.name}/locations?${query.toString()}`);
    for (const each of locations) {
      const address = [...(each.storefrontAddress?.addressLines ?? []), each.storefrontAddress?.locality ?? ''].filter(Boolean).join(', ');
      all.push({
        account_name: account.name,
        location_name: each.name,
        title: each.title ?? '',
        place_id: each.metadata?.placeId ?? '',
        verified: each.metadata?.hasVoiceOfMerchant === true,
        address,
      });
    }
  }
  return all;
}

const STARS: Readonly<Record<string, number>> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export interface GoogleReview {
  name: string;
  reviewer: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
  reply: string;
  reply_at: string | null;
}

interface RawReview {
  name: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
}

export const toReview = (raw: RawReview): GoogleReview => ({
  name: raw.name,
  reviewer: raw.reviewer?.isAnonymous ? '' : (raw.reviewer?.displayName ?? ''),
  rating: STARS[raw.starRating ?? ''] ?? 0,
  comment: raw.comment ?? '',
  created_at: raw.createTime ?? '',
  updated_at: raw.updateTime ?? raw.createTime ?? '',
  reply: raw.reviewReply?.comment ?? '',
  reply_at: raw.reviewReply?.updateTime ?? null,
});

export interface GoogleReviewPage {
  reviews: GoogleReview[];
  average_rating: number | null;
  total_reviews: number | null;
  next_page_token: string | null;
}

/** One page of a location's reviews, newest first, live from Google. */
export async function listReviews(token: string, locationPath: string, pageToken?: string | null): Promise<GoogleReviewPage> {
  const query = new URLSearchParams({ pageSize: '50', orderBy: 'updateTime desc' });
  if (pageToken) query.set('pageToken', pageToken);
  const page = await call<{ reviews?: RawReview[]; averageRating?: number; totalReviewCount?: number; nextPageToken?: string }>(
    token,
    `${V4}/${locationPath}/reviews?${query.toString()}`
  );
  return {
    reviews: (page.reviews ?? []).map(toReview),
    average_rating: typeof page.averageRating === 'number' ? page.averageRating : null,
    total_reviews: typeof page.totalReviewCount === 'number' ? page.totalReviewCount : null,
    next_page_token: page.nextPageToken ?? null,
  };
}

export const getReview = async (token: string, reviewName: string): Promise<GoogleReview> => toReview(await call<RawReview>(token, `${V4}/${reviewName}`));

/** Publish (or replace) the owner's reply. */
export const putReply = (token: string, reviewName: string, comment: string): Promise<unknown> =>
  call(token, `${V4}/${reviewName}/reply`, { method: 'PUT', body: { comment } });

export const deleteReply = (token: string, reviewName: string): Promise<unknown> => call(token, `${V4}/${reviewName}/reply`, { method: 'DELETE' });

const REVIEW_NAME = /^accounts\/\d+\/locations\/\d+\/reviews\/[A-Za-z0-9_-]+$/;

/** A review name must belong to the venue's own mapped location, so a venue can never touch another's review. */
export const reviewBelongsTo = (reviewName: string, locationPath: string): boolean =>
  REVIEW_NAME.test(reviewName) && reviewName.startsWith(`${locationPath}/reviews/`);
