import type { SocialPublishMode } from '../../../social-accounts-page/publish.queries';
import type { SocialPostFormValues } from '../../../social-accounts-page/social-post-form';
import type { SocialChannel } from '../../channels';
import type { CampaignPostValues } from '../posts/post-values';

export { campaignPostSchema, toPostForm } from '../posts/post-values';

export interface CampaignPostFormProps {
  channel: SocialChannel;
  initial: CampaignPostValues;
  onCancel: () => void;
  onKeep: (post: CampaignPostValues) => void;
}

/** The rules a post is judged by while it is written: at a time of its own, or whenever the campaign goes out. */
export const modeOf = (scheduled_at: string): SocialPublishMode => (scheduled_at ? 'SCHEDULE' : 'NOW');

/** Something has been written in it, so what is still missing can be said. */
export const isWritten = ({ text, media }: Pick<CampaignPostValues, 'text' | 'media'>): boolean => text.trim() !== '' || media.length > 0;

/** The post with what the form holds written over it. */
export const fromPostForm = (post: CampaignPostValues, { text, media, post_type, first_comment, collaborators, scheduled_at }: SocialPostFormValues): CampaignPostValues => ({
  ...post,
  text,
  media,
  post_type,
  first_comment,
  collaborators,
  scheduled_at,
});
