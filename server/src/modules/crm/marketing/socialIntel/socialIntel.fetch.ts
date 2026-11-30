import { graphGet } from '../social/providers/meta';
import { SocialApiError } from '../social/providers/http';
import { webAddress, type DiscoveryContext } from '../igLeads/igLead.discovery';
import { INVALID_PARAMETER } from './socialIntel.errors';
import type { IntelMedia, IntelProfile } from './socialIntel.types';

/**
 * One Business Discovery read: the profile and up to `sample` recent media,
 * page by page (bounded), through a connected Duncit account.
 *
 * Only fields the Business Discovery edge documents are asked for. When the
 * app may not ask for one of the optional media fields (Meta answers #100),
 * the read is repeated once with the core fields only, and the missing ones
 * are named in `fields_unavailable` — the profile is never lost for want of
 * an optional field. A later page that fails ends the read with what the
 * earlier pages returned.
 */

const PROFILE_FIELDS = 'id,username,name,biography,website,followers_count,follows_count,media_count,profile_picture_url';
const RICH_MEDIA = ['id', 'caption', 'media_type', 'media_product_type', 'permalink', 'timestamp', 'like_count', 'comments_count'];
const CORE_MEDIA = ['id', 'caption', 'media_type', 'permalink', 'timestamp'];
const PAGE_SIZE = 25;
const MAX_PAGES = 4;
export const MAX_SAMPLE = PAGE_SIZE * MAX_PAGES;
/** Instagram usernames: letters, digits, dot, underscore; up to 30. Anything else never reaches the fields expression. */
const USERNAME = /^[a-z0-9._]{1,30}$/;
/** Meta's paging cursors are base64-ish; anything else is dropped rather than pasted into a request. */
const CURSOR = /^[A-Za-z0-9_=-]{1,512}$/;
const CAPTION_LIMIT = 2200;

interface RawMedia {
  id?: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

interface RawDiscovery {
  business_discovery?: {
    id?: string;
    username?: string;
    name?: string;
    biography?: string;
    website?: string;
    followers_count?: number;
    follows_count?: number;
    media_count?: number;
    profile_picture_url?: string;
    media?: { data?: RawMedia[]; paging?: { cursors?: { after?: string } } };
  };
}

export interface FetchedProfile {
  profile: IntelProfile;
  media: IntelMedia[];
  fields_unavailable: string[];
  /** A later page failed; the media are what the earlier pages returned. */
  partial_error: unknown;
}

export const isUsername = (value: string) => USERNAME.test(value);

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function toMedia(raw: RawMedia): IntelMedia | null {
  if (!raw.id) return null;
  return {
    id: String(raw.id),
    caption: (raw.caption ?? '').slice(0, CAPTION_LIMIT),
    media_type: raw.media_type ?? '',
    media_product_type: raw.media_product_type ?? '',
    permalink: webAddress(raw.permalink),
    timestamp: raw.timestamp ?? null,
    like_count: num(raw.like_count),
    comments_count: num(raw.comments_count),
  };
}

function toProfile(found: NonNullable<RawDiscovery['business_discovery']>, username: string): IntelProfile {
  return {
    ig_user_id: found.id ? String(found.id) : null,
    username: (found.username ?? username).toLowerCase(),
    name: found.name ?? '',
    biography: found.biography ?? '',
    website: webAddress(found.website),
    profile_picture_url: webAddress(found.profile_picture_url),
    followers: num(found.followers_count),
    follows: num(found.follows_count),
    media_count: num(found.media_count),
  };
}

function request(ctx: DiscoveryContext, username: string, mediaFields: readonly string[], size: number, after: string, withProfile: boolean) {
  const media = `media${after ? `.after(${after})` : ''}.limit(${size}){${mediaFields.join(',')}}`;
  const fields = withProfile ? `${PROFILE_FIELDS},${media}` : `username,${media}`;
  return graphGet<RawDiscovery>(ctx.version, `/${ctx.igUserId}`, ctx.token, { fields: `business_discovery.username(${username}){${fields}}` }, ctx.base);
}

const invalidField = (error: unknown) => error instanceof SocialApiError && error.code === INVALID_PARAMETER && error.subcode !== 33;

/** The first page, retried once with the core media fields when Meta refuses an optional one. */
async function firstPage(ctx: DiscoveryContext, username: string, size: number) {
  try {
    return { raw: await request(ctx, username, RICH_MEDIA, size, '', true), fields: RICH_MEDIA };
  } catch (error) {
    if (!invalidField(error)) throw error;
    return { raw: await request(ctx, username, CORE_MEDIA, size, '', true), fields: CORE_MEDIA };
  }
}

/**
 * The profile and recent media, or null when Meta returns no profile for the
 * username. Throws Meta's refusal of the first page (the caller turns it into
 * a diagnostic); a refusal of a later page is returned as `partial_error`.
 */
export async function fetchProfileWithMedia(ctx: DiscoveryContext, username: string, sample: number): Promise<FetchedProfile | null> {
  if (!isUsername(username)) return null;
  const wanted = Math.min(Math.max(Math.trunc(sample), 1), MAX_SAMPLE);
  const first = await firstPage(ctx, username, Math.min(PAGE_SIZE, wanted));
  const found = first.raw.business_discovery;
  if (!found) return null;
  const media: IntelMedia[] = (found.media?.data ?? []).map(toMedia).filter((m): m is IntelMedia => m !== null);
  let after = found.media?.paging?.cursors?.after ?? '';
  let partial: unknown = null;
  for (let page = 1; page < MAX_PAGES && media.length < wanted && CURSOR.test(after); page += 1) {
    try {
      const next = await request(ctx, username, first.fields, Math.min(PAGE_SIZE, wanted - media.length), after, false);
      const rows = (next.business_discovery?.media?.data ?? []).map(toMedia).filter((m): m is IntelMedia => m !== null);
      if (rows.length === 0) break;
      media.push(...rows);
      after = next.business_discovery?.media?.paging?.cursors?.after ?? '';
    } catch (error) {
      partial = error;
      break;
    }
  }
  return {
    profile: toProfile(found, username),
    media: media.slice(0, wanted),
    fields_unavailable: RICH_MEDIA.filter((field) => !first.fields.includes(field)),
    partial_error: partial,
  };
}
