import type { SocialAccountHandle, SocialAppCredentials } from '../social.types';
import { graphBase } from './instagram';
import { graphGet } from './meta';

/**
 * What someone wrote when they @mentioned the account. The mentions webhook
 * only names the media (and the comment, for a comment mention); Instagram
 * lets the mentioned account read that one item back through its own user
 * node — mentioned_media for a caption, mentioned_comment for a comment —
 * even though the media is someone else's.
 */
export interface MentionDetails {
  username: string;
  text: string;
  permalink: string;
  media_type: string;
  /** When Instagram says it was posted; null when it does not say. */
  posted_at: Date | null;
}

export interface MentionRef {
  media_id: string;
  /** '' for a caption mention. */
  comment_id: string;
}

interface RawMedia {
  caption?: string;
  media_type?: string;
  permalink?: string;
  timestamp?: string;
  username?: string;
}

interface RawComment {
  text?: string;
  timestamp?: string;
  username?: string;
  media?: { permalink?: string; media_type?: string };
}

const when = (value: string | undefined): Date | null => {
  const at = value ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
};

/** The mentioning post or comment, read as the mentioned account. Throws what the Graph API refused. */
export async function readMention(account: SocialAccountHandle, creds: SocialAppCredentials, ref: MentionRef): Promise<MentionDetails> {
  const base = graphBase(account);
  if (ref.comment_id) {
    const fields = `mentioned_comment.comment_id(${ref.comment_id}){text,timestamp,username,media{permalink,media_type}}`;
    const out = await graphGet<{ mentioned_comment?: RawComment }>(creds.version, `/${account.external_id}`, account.access_token, { fields }, base);
    const comment = out.mentioned_comment ?? {};
    return {
      username: comment.username ?? '',
      text: comment.text ?? '',
      permalink: comment.media?.permalink ?? '',
      media_type: comment.media?.media_type ?? '',
      posted_at: when(comment.timestamp),
    };
  }
  const fields = `mentioned_media.media_id(${ref.media_id}){caption,media_type,permalink,timestamp,username}`;
  const out = await graphGet<{ mentioned_media?: RawMedia }>(creds.version, `/${account.external_id}`, account.access_token, { fields }, base);
  const media = out.mentioned_media ?? {};
  return {
    username: media.username ?? '',
    text: media.caption ?? '',
    permalink: media.permalink ?? '',
    media_type: media.media_type ?? '',
    posted_at: when(media.timestamp),
  };
}
