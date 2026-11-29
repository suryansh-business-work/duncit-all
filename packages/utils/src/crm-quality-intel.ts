import type { CrmTone } from './crm-quality-labels';

/**
 * Lead Quality V2 on a lead's Quality Score tab: the verification diagnostics,
 * the Instagram findings and each piece of evidence's provenance — copy keys,
 * tones and the two decisions both surfaces make the same way (is this API
 * trouble or a fact about the lead; is this evidence still fresh). Shared by
 * the CRM portal and the Duncit CRM app; literal keys, so the localization
 * gate sees each one.
 */

/** Why the last external verification could not settle something (the API's diagnostic codes). */
export const CRM_DIAGNOSTIC_KEY: Readonly<Record<string, string>> = {
  API_RESTRICTED: 'crm.leadQualityTab.diagApiRestricted',
  PERMISSION_MISSING: 'crm.leadQualityTab.diagPermissionMissing',
  TOKEN_EXPIRED: 'crm.leadQualityTab.diagTokenExpired',
  RATE_LIMITED: 'crm.leadQualityTab.diagRateLimited',
  TEMPORARY_ERROR: 'crm.leadQualityTab.diagTemporaryError',
  INSUFFICIENT_EVIDENCE: 'crm.leadQualityTab.diagInsufficientEvidence',
  CONFLICTING_EVIDENCE: 'crm.leadQualityTab.diagConflictingEvidence',
  UNVERIFIABLE_PROFILE: 'crm.leadQualityTab.diagUnverifiableProfile',
  REAUTHORIZATION_REQUIRED: 'crm.leadQualityTab.diagReauthorizationRequired',
};

/** Codes about the connection or Meta, never about the lead — shown apart so nobody reads them as poor quality. */
const API_CODES: ReadonlySet<string> = new Set(['API_RESTRICTED', 'PERMISSION_MISSING', 'TOKEN_EXPIRED', 'RATE_LIMITED', 'TEMPORARY_ERROR', 'REAUTHORIZATION_REQUIRED']);

export const crmIsApiDiagnostic = (code: string): boolean => API_CODES.has(code);

/** Diagnostics split into API trouble and what they say about the evidence, order kept. */
export function crmSplitDiagnostics<T extends { code: string }>(diagnostics: readonly T[] | null | undefined): { api: T[]; evidence: T[] } {
  const list = diagnostics ?? [];
  return { api: list.filter((d) => crmIsApiDiagnostic(d.code)), evidence: list.filter((d) => !crmIsApiDiagnostic(d.code)) };
}

/** What a deep verification looked for on Instagram. */
export const CRM_FINDING_SIGNAL_KEY: Readonly<Record<string, string>> = {
  PROFILE: 'crm.leadQualityTab.signalProfile',
  CITY: 'crm.leadQualityTab.signalCity',
  OWN_EVENTS: 'crm.leadQualityTab.signalOwnEvents',
  EVENT_PROMOTIONS: 'crm.leadQualityTab.signalEventPromotions',
  TICKETED_EVENTS: 'crm.leadQualityTab.signalTicketedEvents',
  BOOKING_LINK: 'crm.leadQualityTab.signalBookingLink',
  LOCAL_HASHTAGS: 'crm.leadQualityTab.signalLocalHashtags',
  COLLABORATIONS: 'crm.leadQualityTab.signalCollaborations',
  ENGAGEMENT: 'crm.leadQualityTab.signalEngagement',
  POSTING: 'crm.leadQualityTab.signalPosting',
  PUBLIC_CONTACT: 'crm.leadQualityTab.signalPublicContact',
};

export const CRM_FINDING_STATUS_KEY: Readonly<Record<string, string>> = {
  FOUND: 'crm.leadQualityTab.findingFound',
  REVIEW: 'crm.leadQualityTab.findingReview',
  NOT_FOUND: 'crm.leadQualityTab.findingNotFound',
};

export const CRM_FINDING_STATUS_TONE: Readonly<Record<string, CrmTone>> = { FOUND: 'success', REVIEW: 'warning', NOT_FOUND: 'default' };

/** A figure Meta returned, or what the rules read in the account's own words. */
export const CRM_FINDING_KIND_KEY: Readonly<Record<string, string>> = {
  FACT: 'crm.leadQualityTab.kindFact',
  INFERENCE: 'crm.leadQualityTab.kindInference',
};

/** How an automatic decision was reached. Empty for evidence recorded before V2. */
export const CRM_EVIDENCE_METHOD_KEY: Readonly<Record<string, string>> = {
  API_METRIC: 'crm.leadQualityTab.methodApiMetric',
  RULES: 'crm.leadQualityTab.methodRules',
  DATABASE: 'crm.leadQualityTab.methodDatabase',
  WEB: 'crm.leadQualityTab.methodWeb',
  MANUAL: 'crm.leadQualityTab.methodManual',
};

export const CRM_EVIDENCE_CONFIDENCE_KEY: Readonly<Record<string, string>> = {
  HIGH: 'crm.leadQualityTab.confidenceHigh',
  MEDIUM: 'crm.leadQualityTab.confidenceMedium',
  LOW: 'crm.leadQualityTab.confidenceLow',
};

export type CrmEvidenceFreshness = 'FRESH' | 'STALE';

/** FRESH until `expires_at`, STALE after; null for evidence that does not expire (a person's decision, a database check). */
export function crmEvidenceFreshness(expiresAt: string | null | undefined, now: Date = new Date()): CrmEvidenceFreshness | null {
  if (!expiresAt) return null;
  const at = new Date(expiresAt).getTime();
  if (!Number.isFinite(at)) return null;
  return at < now.getTime() ? 'STALE' : 'FRESH';
}

/** "+5", "−3" or "0" — a preview's score change (two decimals at most). */
export function crmFormatDelta(delta: number): string {
  const rounded = Math.round(delta * 100) / 100;
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return '0';
}
