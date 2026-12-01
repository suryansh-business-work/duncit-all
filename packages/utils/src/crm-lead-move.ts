import type { CrmTone } from './crm-quality-labels';

/**
 * CRM › Tools › Move leads: what the form and the result show — literal copy
 * keys, so the localization gate sees each one. Shared by the CRM portal and
 * the Duncit CRM app.
 */

/** Each lead type as the list it is filed under ("Venue leads"). */
export const CRM_MOVE_LEAD_TYPE_KEY = {
  VENUE_LEAD: 'crm.moveLeads.typeVenue',
  HOST_LEAD: 'crm.moveLeads.typeHost',
  ECOMM_LEAD: 'crm.moveLeads.typeEcomm',
  CREATOR_LEAD: 'crm.moveLeads.typeCreator',
  COMMUNITY_LEAD: 'crm.moveLeads.typeCommunity',
} as const;

export const CRM_MOVE_OUTCOME_KEY = {
  MOVED: 'crm.moveLeads.outcomeMoved',
  SKIPPED: 'crm.moveLeads.outcomeSkipped',
  FAILED: 'crm.moveLeads.outcomeFailed',
} as const;

export const CRM_MOVE_OUTCOME_TONE: Readonly<Record<keyof typeof CRM_MOVE_OUTCOME_KEY, CrmTone>> = {
  MOVED: 'success',
  SKIPPED: 'info',
  FAILED: 'error',
};

/** The part of a moved lead's row its detail line is read from. */
export interface CrmMoveRowDetail {
  reason: string;
  carried_fields: readonly string[];
}

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** Why a lead did not move, or which of its fields went into its notes; empty when neither applies. */
export function crmMoveRowDetail(row: CrmMoveRowDetail, t: Translate): string {
  if (row.reason) return row.reason;
  if (row.carried_fields.length === 0) return '';
  return t('crm.moveLeads.keptInNotes', { vars: { fields: row.carried_fields.join(', ') } });
}
