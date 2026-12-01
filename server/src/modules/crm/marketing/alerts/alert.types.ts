import type { SocialPlatform } from '../social/social.types';

/** What the Marketing portal's bell tells of. */
export const ALERT_KINDS = ['DM', 'COMMENT', 'AI_HANDOVER', 'APPROVAL', 'POST_FAILED', 'POST_PUBLISHED', 'POST_DELETED', 'ACCOUNT_TROUBLE', 'AD_REQUEST'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** What only those who run the team decide on, and so are told of. */
export const MANAGER_KINDS: ReadonlySet<AlertKind> = new Set<AlertKind>(['APPROVAL', 'AD_REQUEST']);

export interface Alert {
  /** The same for the same event, however often it is read. */
  id: string;
  kind: AlertKind;
  /** When Duncit learned of it. */
  at: Date;
  /** The chat, comment, run, post, campaign, account or ad request it is about. */
  ref_id: string;
  platform: SocialPlatform | null;
  account_name: string;
  /** Who did it, as far as the network says; '' when it does not. */
  who: string;
  /** Their words, the post's, or why; '' when there are none. */
  text: string;
}

export const ALERT_MUTES = ['OFF', 'HOUR', 'EIGHT_HOURS', 'ALWAYS'] as const;
export type AlertMute = (typeof ALERT_MUTES)[number];
