import { blankSocialPostValues, keepMeasured, PUBLISH_RULES, postMedia, socialPostSchema, type SocialPostFormValues } from '../../../social-accounts-page/social-post-form';
import type { SocialChannel } from '../../channels';
import type { T } from '../../labels';
import type { SocialCampaignContent, SocialCampaignPost, SocialCampaignPostInput } from '../queries';

/** One post of a campaign while it is being written: what the composer holds of it, and what only the campaign knows. */
export interface CampaignPostValues extends Pick<SocialPostFormValues, 'text' | 'media' | 'post_type' | 'first_comment' | 'collaborators'> {
  /** Tells it from the others, saved or not. */
  key: string;
  /** Its own in the campaign; empty until it is saved. */
  id: string;
  /** A time of its own, ISO; empty goes out with the campaign. */
  scheduled_at: string;
  /** What it was made from, when it was made from something. */
  idea_id: string;
  reel_project_id: string;
  pod_id: string;
}

let made = 0;

/** A post with nothing written in it, or with what is given. */
export function newPost(over: Partial<CampaignPostValues> = {}): CampaignPostValues {
  made += 1;
  return { text: '', media: [], post_type: 'FEED', first_comment: '', collaborators: [], id: '', scheduled_at: '', idea_id: '', reel_project_id: '', pod_id: '', ...over, key: `post-${made}` };
}

/** Whether a network shows posts in more ways than one, and so asks which. */
export const hasPostTypes = (channel: SocialChannel): boolean => PUBLISH_RULES[channel].postTypes.length > 1;

/** A campaign's post as the composer's fields hold it, going to this network alone. */
export const toPostForm = (channel: SocialChannel, { text, media, post_type, first_comment, collaborators, scheduled_at }: CampaignPostValues): SocialPostFormValues =>
  blankSocialPostValues({ text, media, post_type, first_comment, collaborators, scheduled_at, account_ids: [channel], mode: scheduled_at ? 'SCHEDULE' : 'NOW' });

/** The composer's own rules for a post to this network, whichever of its accounts it goes to. */
export const campaignPostSchema = (t: T, channel: SocialChannel) => socialPostSchema(t, [{ id: channel, platform: channel }]);

/** Everything that stops a post going out, in words and each once. */
export function postProblems(t: T, channel: SocialChannel, post: CampaignPostValues): string[] {
  const { error } = campaignPostSchema(t, channel).safeParse(toPostForm(channel, post));
  return [...new Set(error?.issues.map((issue) => issue.message))];
}

/** Made from a reel, and without its video where the network would show one. It can go out so; it was hardly meant to. */
export const awaitsReel = (channel: SocialChannel, { reel_project_id, media }: CampaignPostValues): boolean =>
  reel_project_id !== '' && media.length === 0 && PUBLISH_RULES[channel].media.includes('VIDEO');

/** A stored campaign's posts in the order they were planned, then any added from the calendar since. */
export function inOrder({ plan, posts }: Pick<SocialCampaignContent, 'plan' | 'posts'>): SocialCampaignPost[] {
  const place = new Map(plan.map(({ post_id }, index) => [post_id, index]));
  const of = ({ id }: SocialCampaignPost) => place.get(id) ?? plan.length;
  return [...posts].sort((a, b) => of(a) - of(b));
}

/** A stored post as it is opened. A caption written for the network alone is what the network shows, so it is what is changed. */
export const fromStoredPost = (channel: SocialChannel, post: SocialCampaignPost, scheduled_at: string): CampaignPostValues =>
  newPost({
    id: post.id,
    text: post.captions.find((caption) => caption.platform === channel)?.text || post.text,
    media: postMedia(post),
    post_type: post.post_type,
    first_comment: post.first_comment,
    collaborators: post.collaborators,
    scheduled_at,
    idea_id: post.idea_id ?? '',
    reel_project_id: post.reel_project_id ?? '',
    pod_id: post.pod_id ?? '',
  });

type Source = Pick<SocialCampaignPostInput, 'id' | 'idea_id' | 'reel_project_id' | 'pod_id'>;

/** Which post it is or, of a new one, what it was made from: a saved post keeps that by itself. */
const sourceOf = ({ id, idea_id, reel_project_id, pod_id }: CampaignPostValues): Source =>
  id ? { id } : Object.fromEntries(Object.entries({ idea_id, reel_project_id, pod_id }).filter(([, value]) => value));

/** A post as the API takes it. */
export const toPostInput = (post: CampaignPostValues): SocialCampaignPostInput => ({
  ...sourceOf(post),
  text: post.text,
  media: post.media.map(keepMeasured),
  post_type: post.post_type,
  first_comment: post.first_comment.trim(),
  collaborators: post.collaborators,
  scheduled_at: post.scheduled_at || null,
});
