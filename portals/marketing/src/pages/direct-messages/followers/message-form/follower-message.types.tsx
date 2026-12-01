import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { messageLength } from '../../../inbox-page/new-message-form';
import type { SocialFollower } from '../queries';

export { messageLength };

export interface FollowerMessageValues {
  text: string;
}

/** A message by hand goes out in the network's own app, so only the log's own limit holds it. */
export const BY_HAND_MAX = 10_000;

export const followerMessageMax = (follower: Pick<SocialFollower, 'reach' | 'max_length'>): number =>
  follower.reach === 'NOW' ? follower.max_length ?? BY_HAND_MAX : BY_HAND_MAX;

/** Words that fit the network. The server checks the same, and whether the follower can be messaged. */
export const followerMessageSchema = (t: Translate, max: number) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(1, t('marketing.followers.wordsRequired'))
      .refine((text) => messageLength(text) <= max, t('marketing.followers.wordsTooLong', { vars: { max } })),
  });

export interface FollowerMessageFormProps {
  follower: SocialFollower;
  busy: boolean;
  /** The server's refusal, shown in the form until the next try. */
  serverError: string | null;
  /** True when it went (or was recorded). `allow_placeholders` is the sender saying the brackets in it are meant. */
  onSubmit: (values: FollowerMessageValues & { allow_placeholders?: boolean }) => Promise<boolean>;
  onCancel: () => void;
}
