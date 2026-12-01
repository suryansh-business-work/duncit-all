import { mediaFromUrl, PUBLISH_RULES } from '../../../social-accounts-page/social-post-form';
import { ideaText } from '../../../social-accounts-page/ideas/idea-text';
import type { SocialIdea } from '../../../social-accounts-page/publish.queries';
import type { SocialChannel } from '../../channels';
import type { PodSource, ReelSource } from '../queries';
import { newPost, type CampaignPostValues } from './post-values';

/** The posts an idea, a reel or a pod makes. Nothing in one is settled: it opens to be read over first. */

/** The parts there are, a line apart. */
const lines = (...parts: readonly string[]): string => parts.filter(Boolean).join('\n\n');

const tags = (hashtags: readonly string[]): string => hashtags.map((tag) => `#${tag}`).join(' ');

export const postFromIdea = (idea: SocialIdea): CampaignPostValues => newPost({ text: ideaText(idea), idea_id: idea.id });

/** A reel's words for the network, or its own for any. Its video is exported from Reel Studio and added by hand. */
export function postFromReel(channel: SocialChannel, reel: ReelSource): CampaignPostValues {
  const words = reel.variants.find((variant) => variant.platform === channel) ?? reel.variants.at(0);
  return newPost({
    text: words ? lines(words.caption, tags(words.hashtags)) : reel.name,
    reel_project_id: reel.id,
    post_type: PUBLISH_RULES[channel].postTypes.includes('REEL') ? 'REEL' : 'FEED',
  });
}

/** A pod's caption and the way to it, with its banners where the network takes pictures. */
export function postFromPod(channel: SocialChannel, pod: PodSource): CampaignPostValues {
  const { media, maxMedia, maxCollaborators } = PUBLISH_RULES[channel];
  return newPost({
    text: lines(pod.caption, pod.pod_url, tags(pod.hashtags)),
    media: media.includes('IMAGE') ? pod.slides.slice(0, maxMedia).map(({ url }) => mediaFromUrl(url)) : [],
    collaborators: pod.collaborators.slice(0, maxCollaborators),
    pod_id: pod.pod_id,
  });
}
