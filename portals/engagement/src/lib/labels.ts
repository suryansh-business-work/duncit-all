import type { EngagementCallOutcome } from '@duncit/forms/schemas';
import type { EngagementPartnerKind } from './queries';

/**
 * Translation keys by value, written out so the translation gate can see
 * every key the console renders.
 */
export const KIND_TAB_LABEL: Readonly<Record<'ALL' | EngagementPartnerKind, string>> = {
  ALL: 'engagement.kind.ALL',
  HOST: 'engagement.kind.HOST',
  VENUE: 'engagement.kind.VENUE',
  CLUB_ADMIN: 'engagement.kind.CLUB_ADMIN',
  BRAND: 'engagement.kind.BRAND',
};

/** One partner's kind, in the singular. */
export const KIND_LABEL: Readonly<Record<EngagementPartnerKind, string>> = {
  HOST: 'engagement.kind.one.HOST',
  VENUE: 'engagement.kind.one.VENUE',
  CLUB_ADMIN: 'engagement.kind.one.CLUB_ADMIN',
  BRAND: 'engagement.kind.one.BRAND',
};

export const OUTCOME_LABEL: Readonly<Record<EngagementCallOutcome, string>> = {
  CONNECTED: 'engagement.call.outcomes.CONNECTED',
  NO_ANSWER: 'engagement.call.outcomes.NO_ANSWER',
  BUSY: 'engagement.call.outcomes.BUSY',
  CALL_BACK: 'engagement.call.outcomes.CALL_BACK',
  NOT_INTERESTED: 'engagement.call.outcomes.NOT_INTERESTED',
  WRONG_NUMBER: 'engagement.call.outcomes.WRONG_NUMBER',
};
