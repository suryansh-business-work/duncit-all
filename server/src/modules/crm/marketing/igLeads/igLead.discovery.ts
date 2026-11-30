import { SocialAccountModel } from '../social/social.model';
import { socialCredentials } from '../social/social.credentials';
import { openToken } from '../social/social.tokens';
import { FACEBOOK_GRAPH, INSTAGRAM_GRAPH, graphGet } from '../social/providers/meta';
import { SocialApiError } from '../social/providers/http';
import type { SocialProvider } from '../social/social.types';
import type { DiscoveredProfile } from './igLead.types';

/**
 * Instagram Business Discovery: the public profile of another business or
 * creator account, read through one of Duncit's own connected Instagram
 * accounts. It is the only official way to read someone else's profile, and
 * it answers for business and creator accounts only — a personal account is
 * not readable, which is also where the line for outreach belongs.
 */
const FIELDS = 'username,name,biography,website,followers_count,follows_count,media_count,profile_picture_url,media.limit(1){timestamp,permalink}';

interface Discovery {
  business_discovery?: {
    username?: string;
    name?: string;
    biography?: string;
    website?: string;
    followers_count?: number;
    follows_count?: number;
    media_count?: number;
    profile_picture_url?: string;
    media?: { data?: Array<{ timestamp?: string; permalink?: string }> };
  };
}

/** Only a web address is kept — the page renders it as a link, so nothing like `javascript:` gets through. */
export function webAddress(raw?: string): string {
  try {
    const url = new URL((raw ?? '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

/**
 * The connected account a Business Discovery call is made through: its
 * Instagram user id, its opened token, the Graph version of the app that
 * issued the token and the host that honours it. The token stays in memory
 * for the caller and is never returned from the server.
 */
export interface DiscoveryContext {
  igUserId: string;
  token: string;
  version: string;
  base: string;
  account: { id: string; handle: string; provider: SocialProvider };
}

/**
 * The first connected Instagram account, ready to call through, or null when
 * there is none (or its app is not set up). An account connected with
 * Instagram login reads through graph.instagram.com; one connected through
 * Facebook keeps reading through graph.facebook.com on its Page token.
 */
export async function discoveryContext(): Promise<DiscoveryContext | null> {
  const account = await SocialAccountModel.findOne({ platform: 'INSTAGRAM', status: 'CONNECTED' })
    .sort({ _id: 1 })
    .select('+access_token external_id provider env_entry_id handle')
    .lean<{ _id: unknown; external_id: string; access_token?: string; provider: SocialProvider; env_entry_id?: unknown; handle?: string }>();
  if (!account?.access_token) return null;
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) return null;
  return {
    igUserId: account.external_id,
    // Stored sealed (social.tokens.ts); opened here, for this caller only.
    token: openToken(account.access_token),
    version: creds.version,
    base: account.provider === 'INSTAGRAM' ? INSTAGRAM_GRAPH : FACEBOOK_GRAPH,
    account: { id: String(account._id), handle: account.handle ?? '', provider: account.provider },
  };
}

export interface DiscoveryReader {
  read: (username: string) => Promise<DiscoveredProfile | null>;
}

/** A reader bound to the first connected Instagram account, or null when there is none. */
export async function discoveryReader(): Promise<DiscoveryReader | null> {
  const context = await discoveryContext();
  if (!context) return null;
  return {
    async read(username) {
      try {
        const res = await graphGet<Discovery>(
          context.version,
          `/${context.igUserId}`,
          context.token,
          { fields: `business_discovery.username(${username}){${FIELDS}}` },
          context.base
        );
        const found = res.business_discovery;
        if (!found) return null;
        return {
          username: (found.username ?? username).toLowerCase(),
          name: found.name ?? '',
          bio: found.biography ?? '',
          website: webAddress(found.website),
          followers: found.followers_count ?? null,
          follows: found.follows_count ?? null,
          media_count: found.media_count ?? null,
          profile_picture_url: found.profile_picture_url ?? '',
          last_post_at: found.media?.data?.[0]?.timestamp ?? null,
          last_post_url: webAddress(found.media?.data?.[0]?.permalink),
        };
      } catch (error) {
        // A dead token would turn every profile into a skip; that is the run failing.
        if (error instanceof SocialApiError && error.expired) {
          throw new Error('The connected Instagram account needs reconnecting in Social Accounts.');
        }
        // Meta answers a personal or missing account with an error, which for
        // a discovery run is an ordinary "not a business" and is counted as skipped.
        return null;
      }
    },
  };
}

export async function discoveryReady(): Promise<boolean> {
  return (await SocialAccountModel.exists({ platform: 'INSTAGRAM', status: 'CONNECTED' })) !== null;
}
