import type { SocialAccountHandle, SocialAppCredentials, SocialPlatform } from '../social.types';
import { SocialApiError, bearer, socialFetch, withQuery } from './http';
import { graphBase } from './instagram';
import { LINKEDIN_API, LINKEDIN_SERVICE, linkedinHeaders } from './linkedin';
import { FACEBOOK_GRAPH, graphDelete } from './meta';
import { THREADS_API, THREADS_SERVICE } from './threads';
import { X_API, X_SERVICE } from './x';
import { YOUTUBE_SERVICE } from './youtube';

/**
 * Taking a post down from the network it went to. Every network has its own
 * permission for it, and a connection made without that permission is told so
 * before anything is asked of the network.
 */
export interface PostDeleter {
  /** What the connection must have been granted. */
  scope: string;
  remove(account: SocialAccountHandle, externalId: string, creds: SocialAppCredentials): Promise<void>;
}

const YOUTUBE_VIDEOS = 'https://www.googleapis.com/youtube/v3/videos';

export const POST_DELETERS: Record<SocialPlatform, PostDeleter> = {
  INSTAGRAM: {
    scope: 'instagram_manage_contents',
    async remove(account, externalId, creds) {
      await graphDelete(creds.version, `/${externalId}`, account.access_token, graphBase(account));
    },
  },
  FACEBOOK: {
    scope: 'pages_manage_posts',
    async remove(account, externalId, creds) {
      await graphDelete(creds.version, `/${externalId}`, account.access_token, FACEBOOK_GRAPH);
    },
  },
  THREADS: {
    scope: 'threads_delete',
    async remove(account, externalId, creds) {
      const url = withQuery(`${THREADS_API}/${creds.version}/${externalId}`, { access_token: account.access_token });
      await socialFetch(THREADS_SERVICE, url, { method: 'DELETE' });
    },
  },
  YOUTUBE: {
    scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
    async remove(account, externalId) {
      await socialFetch(YOUTUBE_SERVICE, withQuery(YOUTUBE_VIDEOS, { id: externalId }), { method: 'DELETE', headers: bearer(account.access_token) });
    },
  },
  LINKEDIN: {
    scope: 'w_organization_social',
    async remove(account, externalId, creds) {
      await socialFetch(LINKEDIN_SERVICE, `${LINKEDIN_API}/posts/${encodeURIComponent(externalId)}`, {
        method: 'DELETE',
        headers: { ...linkedinHeaders(account.access_token, creds.version), 'X-RestLi-Method': 'DELETE' },
      });
    },
  },
  X: {
    scope: 'tweet.write',
    async remove(account, externalId) {
      await socialFetch(X_SERVICE, `${X_API}/tweets/${encodeURIComponent(externalId)}`, { method: 'DELETE', headers: bearer(account.access_token) });
    },
  },
};

/**
 * Whether a connection may delete posts. One stored before permissions were
 * kept names none: the network is left to say.
 */
export const mayDelete = (platform: SocialPlatform, scopes: readonly string[]): boolean => scopes.length === 0 || new Set(scopes).has(POST_DELETERS[platform].scope);

/**
 * The network answered that there is no such post. Meta answers alike for a
 * post that is gone and one the connection may not see, so only a plain 404
 * or 410 counts.
 */
export const isAlreadyGone = (error: unknown): boolean => error instanceof SocialApiError && (error.status === 404 || error.status === 410);
