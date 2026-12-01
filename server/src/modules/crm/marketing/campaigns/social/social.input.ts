import { z } from 'zod';
import type { SocialMediaType, SocialPostType } from '../../social/social.types';
import { bad, flag, line } from '../campaign.input';
import { SOCIAL_CHANNELS, type SocialChannel } from '../campaign.types';

/** What a campaign of posts is saved from. Each post's own content is checked by the composer's service, as any post's is. */

export interface CampaignPostInput {
  /** Set to change a post of this campaign. */
  id?: string | null;
  text?: string | null;
  media?: { url: string; type: SocialMediaType; width?: number | null; height?: number | null; duration_s?: number | null }[] | null;
  post_type?: SocialPostType | null;
  first_comment?: string | null;
  collaborators?: string[] | null;
  idea_id?: string | null;
  reel_project_id?: string | null;
  pod_id?: string | null;
  /** A time of its own; without one it goes out when the campaign does. */
  scheduled_at?: string | null;
}

export interface SocialCampaignInput {
  id?: string | null;
  channel: SocialChannel;
  name: string;
  description?: string | null;
  goal?: string | null;
  account_ids?: string[] | null;
  posts?: CampaignPostInput[] | null;
  needs_approval?: boolean | null;
}

const MAX_POSTS = 30;
const MAX_ACCOUNTS = 20;

const schema = z.object({
  channel: z.enum(SOCIAL_CHANNELS),
  name: z.string().trim().min(3).max(120),
  description: line(600),
  goal: line(200),
  account_ids: z.array(z.string()).max(MAX_ACCOUNTS).nullish().transform((ids) => [...new Set(ids ?? [])]),
  needs_approval: flag(false),
  posts: z.array(z.custom<CampaignPostInput>()).max(MAX_POSTS).nullish().transform((posts) => posts ?? []),
});

export type CampaignFields = Omit<z.infer<typeof schema>, 'posts'>;

/** A post as it was written, with the time of its own it may have. */
export interface WrittenPost {
  id: string | null;
  at: Date | null;
  content: CampaignPostInput;
}

function written(content: CampaignPostInput, index: number): WrittenPost {
  const at = content.scheduled_at ? new Date(content.scheduled_at) : null;
  if (at && Number.isNaN(at.getTime())) throw bad(`posts.${index}.scheduled_at: pick a date and a time`, 'posts');
  return { id: content.id || null, at, content };
}

/** The campaign's own fields and its posts, or the first thing wrong with them, said about its field. */
export function parseCampaign(input: SocialCampaignInput): { fields: CampaignFields; posts: WrittenPost[] } {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    throw bad(`${path.join('.')}: ${message}`, String(path[0]));
  }
  const { posts, ...fields } = parsed.data;
  return { fields, posts: posts.map((post, index) => written(post, index)) };
}
