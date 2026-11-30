import type { StatusChipColor } from '@duncit/ui';
import type { CrmLeadType } from '../leads-shared/types';
import type { CrmLeadMoveOutcome } from './queries';

/**
 * The lead types and outcomes Move leads renders, mapped to their
 * Localization keys — written out in full so the translation gate can see
 * every key a screen shows.
 */

export const LEAD_TYPES: readonly CrmLeadType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'];

export const LEAD_TYPE_LABEL: Record<CrmLeadType, string> = {
  VENUE_LEAD: 'marketing.moveLeads.typeVenue',
  HOST_LEAD: 'marketing.moveLeads.typeHost',
  ECOMM_LEAD: 'marketing.moveLeads.typeEcomm',
  CREATOR_LEAD: 'marketing.moveLeads.typeCreator',
  COMMUNITY_LEAD: 'marketing.moveLeads.typeCommunity',
};

export const OUTCOME_LABEL: Record<CrmLeadMoveOutcome, string> = {
  MOVED: 'marketing.moveLeads.outcomeMoved',
  SKIPPED: 'marketing.moveLeads.outcomeSkipped',
  FAILED: 'marketing.moveLeads.outcomeFailed',
};

export const OUTCOME_COLORS: Record<CrmLeadMoveOutcome, StatusChipColor> = {
  MOVED: 'success',
  SKIPPED: 'info',
  FAILED: 'error',
};

/** The bounds the API holds a move to (server leadMove.rules.ts MOVE_LIMITS). */
export const MOVE_LIMITS = { leads: 100, reason: 300 } as const;
