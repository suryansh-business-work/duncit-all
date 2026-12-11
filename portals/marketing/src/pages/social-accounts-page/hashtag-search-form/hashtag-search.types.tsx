import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { isInstagramHashtag } from '@duncit/regex';
import type { SocialAccount } from '../queries';

export type SocialHashtagEdge = 'TOP' | 'RECENT';

/** The account choice that lets the server pick the first Instagram account connected through Facebook. */
export const AUTO_ACCOUNT = 'auto';

/** One hashtag, which posts of it, and the account to search through (AUTO_ACCOUNT lets the server pick). */
export interface HashtagSearchValues {
  hashtag: string;
  edge: SocialHashtagEdge;
  account_id: string;
}

export const hashtagSearchDefaults: HashtagSearchValues = { hashtag: '', edge: 'TOP', account_id: AUTO_ACCOUNT };

/** "#RunClub " → "runclub", the way Instagram (and the server) keys a hashtag. */
export const hashtagOf = (raw: string): string => raw.trim().replace(/^#/, '').toLowerCase();

export const hashtagSearchSchema = (t: Translate) =>
  z.object({
    hashtag: z
      .string()
      .trim()
      .min(1, t('marketing.socialHashtags.hashtagRequired'))
      // An empty value is the `min` message's to report, not this one's.
      .refine((value) => value === '' || isInstagramHashtag(hashtagOf(value)), t('marketing.socialHashtags.hashtagInvalid')),
    edge: z.enum(['TOP', 'RECENT']),
    account_id: z.string(),
  });

export interface HashtagSearchFormProps {
  busy: boolean;
  /** The connected accounts; only the Instagram ones are offered. */
  accounts: readonly SocialAccount[];
  onSubmit: (values: HashtagSearchValues) => void;
}
