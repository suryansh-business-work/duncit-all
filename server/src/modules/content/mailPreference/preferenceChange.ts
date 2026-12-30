/**
 * How and why a preference changed, for email and WhatsApp alike.
 *
 * The event row already said who, what and when. These are the parts that make
 * it an explanation: what the person did (a signup box, a switch, a link in an
 * email, a reply), which message took them there, and — when they chose to say —
 * why. Rows written before this carry none of them and read as "not recorded".
 */

import { MARKETING_WORDING_KEYS, type MarketingWordingKey } from '@modules/content/marketingConsent/marketingWording';

export const PREFERENCE_TRIGGERS = [
  'SIGNUP',
  'SETTINGS',
  'SETTINGS_ALL',
  'UNSUBSCRIBE_LINK',
  'UNSUBSCRIBE_LINK_ALL',
  'REPLY_KEYWORD',
  'TEAM_RECORDED',
] as const;
export type PreferenceTrigger = (typeof PREFERENCE_TRIGGERS)[number];

export const OPT_OUT_REASONS = ['TOO_MANY', 'NOT_RELEVANT', 'NEVER_ASKED', 'PRIVACY', 'OTHER'] as const;
export type OptOutReason = (typeof OPT_OUT_REASONS)[number];

/** How a yes or no the team recorded was given. */
export const CONSENT_PROOF_SOURCES = ['FORM', 'EVENT', 'IN_PERSON', 'PHONE_CALL', 'CHAT', 'EMAIL_REPLY', 'OTHER'] as const;
export type ConsentProofSource = (typeof CONSENT_PROOF_SOURCES)[number];

/** What the team keeps as proof of an answer somebody gave them. */
export interface ConsentProof {
  proof_source: ConsentProofSource;
  proof: string;
  recorded_by: string;
}

export const NO_PROOF = { proof_source: '', proof: '', recorded_by: '' } as const;

/** The words a yes to marketing answered, by what the person did. A keyword reply and a team record answer no words of ours. */
export function wordingKeyOf(
  { trigger, wordingKey }: Pick<PreferenceChange, 'trigger' | 'wordingKey'>,
  switchKey: MarketingWordingKey
): MarketingWordingKey | null {
  if (wordingKey) return wordingKey;
  if (!trigger || trigger === 'REPLY_KEYWORD' || trigger === 'TEAM_RECORDED') return null;
  return trigger === 'SIGNUP' ? MARKETING_WORDING_KEYS.SIGNUP : switchKey;
}

/** What a caller knows about the change it is making. */
export interface PreferenceChange {
  trigger?: PreferenceTrigger;
  /** The message behind it, as {@link cleanPreferenceRef} keeps it. */
  ref?: string | null;
  /** False where telling the person is wrong: a new member who left a box unticked opted out of nothing. */
  confirm?: boolean;
  /** The words they answered, when they are not the switch's own. */
  wordingKey?: MarketingWordingKey;
  /** Set only on an answer the team recorded for somebody. */
  record?: ConsentProof;
}

/** How long after an opt-out a reason still belongs to it. */
export const REASON_WINDOW_MS = 30 * 60 * 1000;

export const REF_CAMPAIGN = 'campaign';
export const REF_TEMPLATE = 'template';

const REF_SHAPE = /^(campaign|template):([\w.-]{1,80})$/;

/**
 * The `r` an unsubscribe link carries: which campaign or template it was in.
 *
 * It is attribution and nothing else — the signature in the link covers the
 * address alone — so anything that is not one of the two shapes is dropped
 * rather than refused: a mangled link must still unsubscribe.
 */
export function cleanPreferenceRef(raw?: string | null): string {
  const ref = (raw ?? '').trim();
  return REF_SHAPE.test(ref) ? ref : '';
}

/** A stored ref as its two halves, or null when there is none. */
export function parsePreferenceRef(ref?: string | null): { kind: string; id: string } | null {
  const match = REF_SHAPE.exec(ref ?? '');
  return match ? { kind: match[1], id: match[2] } : null;
}

/** The fields one event row stores for the change that made it. */
export const changeFields = (change: PreferenceChange) => ({
  trigger: change.trigger ?? '',
  ref: cleanPreferenceRef(change.ref),
  ...(change.record ?? NO_PROOF),
});
