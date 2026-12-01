import type { SocialCommentRemover } from '../social.comment.types';
import type { SocialPlatform } from '../social.types';
import { bearer, socialFetch, withQuery } from './http';
import { graphBase } from './instagram';
import { LINKEDIN_API, LINKEDIN_SERVICE, linkedinHeaders, orgUrn } from './linkedin';
import { FACEBOOK_GRAPH, graphDelete } from './meta';
import { threadsPost } from './threads';
import { X_API, X_SERVICE } from './x';
import { YOUTUBE_SERVICE } from './youtube';

/**
 * Taking somebody's comment off one of our posts, as far as each network's API
 * lets the post's owner go: Instagram, Facebook and LinkedIn delete it, YouTube
 * rejects it (off the video, with its replies), Threads and X can only hide it.
 */
const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';

/** `DELETE /{ig-comment-id}` on the host the token belongs to. */
const instagramRemover: SocialCommentRemover = {
  how: 'DELETE',
  async remove(account, target, creds) {
    await graphDelete(creds.version, `/${target.comment_id}`, account.access_token, graphBase(account));
  },
};

/** `DELETE /{comment-id}` with the Page's token: `pages_manage_engagement`. */
const facebookRemover: SocialCommentRemover = {
  how: 'DELETE',
  async remove(account, target, creds) {
    await graphDelete(creds.version, `/${target.comment_id}`, account.access_token, FACEBOOK_GRAPH);
  },
};

/** `POST /{reply-id}/manage_reply`: Threads lets an account hide a reply, never delete somebody else's. */
const threadsRemover: SocialCommentRemover = {
  how: 'HIDE',
  async remove(account, target, creds) {
    await threadsPost(creds.version, `/${target.comment_id}/manage_reply`, account.access_token, { hide: 'true' });
  },
};

/** `comments.setModerationStatus` to rejected: how YouTube removes another person's comment. It answers 204. */
const youtubeRemover: SocialCommentRemover = {
  how: 'REJECT',
  async remove(account, target) {
    await socialFetch(
      YOUTUBE_SERVICE,
      withQuery(`${YOUTUBE_API}/comments/setModerationStatus`, { id: target.comment_id, moderationStatus: 'rejected' }),
      { method: 'POST', headers: bearer(account.access_token) }
    );
  },
};

/** The comment's own id: the last part of `urn:li:comment:(urn:li:activity:7,8)`, or the id as it is. */
export function linkedinCommentId(external: string): string {
  const last = external.slice(external.lastIndexOf(',') + 1);
  return last.endsWith(')') ? last.slice(0, -1) : last;
}

/** `DELETE /socialActions/{post}/comments/{id}?actor=` as the Page: `w_organization_social`. */
const linkedinRemover: SocialCommentRemover = {
  how: 'DELETE',
  async remove(account, target, creds) {
    const post = encodeURIComponent(target.post_id);
    const id = encodeURIComponent(linkedinCommentId(target.comment_id));
    await socialFetch(LINKEDIN_SERVICE, withQuery(`${LINKEDIN_API}/socialActions/${post}/comments/${id}`, { actor: orgUrn(account.external_id) }), {
      method: 'DELETE',
      headers: linkedinHeaders(account.access_token, creds.version),
    });
  },
};

/** `PUT /2/tweets/{id}/hidden`: `tweet.moderate.write`. X deletes only what the account itself wrote. */
const xRemover: SocialCommentRemover = {
  how: 'HIDE',
  async remove(account, target) {
    await socialFetch(X_SERVICE, `${X_API}/tweets/${encodeURIComponent(target.comment_id)}/hidden`, {
      method: 'PUT',
      headers: { ...bearer(account.access_token), 'content-type': 'application/json' },
      body: JSON.stringify({ hidden: true }),
    });
  },
};

/** How each network takes a comment down. */
export const REMOVERS: Record<SocialPlatform, SocialCommentRemover> = {
  INSTAGRAM: instagramRemover,
  FACEBOOK: facebookRemover,
  THREADS: threadsRemover,
  YOUTUBE: youtubeRemover,
  LINKEDIN: linkedinRemover,
  X: xRemover,
};
