import type { CrmTone } from './crm-quality-labels';

/**
 * CRM › Lead Research: the copy keys, tones and small rules of the review
 * queue, a candidate and the discoveries. Shared by the CRM portal's page and
 * the Duncit CRM app's, so both word and colour every value the API returns
 * the same way (literal keys, so the localization gate sees each one).
 */

/** What the server keeps of a decision note. */
export const CRM_DECISION_NOTE_MAX = 300;

/** Where a candidate came from. */
export const CRM_CANDIDATE_ORIGIN_KEY: Readonly<Record<string, string>> = {
  DISCOVERY: 'crm.leadResearch.originDiscovery',
  MCP: 'crm.leadResearch.originMcp',
};

/** What Add to CRM did with one candidate. */
export const CRM_APPROVAL_OUTCOME_KEY: Readonly<Record<string, string>> = {
  ADDED: 'crm.leadResearch.outcomeAdded',
  DUPLICATE: 'crm.leadResearch.outcomeDuplicate',
  NOT_QUALIFIED: 'crm.leadResearch.outcomeNotQualified',
  SKIPPED: 'crm.leadResearch.outcomeSkipped',
  FAILED: 'crm.leadResearch.outcomeFailed',
};

export const CRM_APPROVAL_OUTCOME_TONE: Readonly<Record<string, CrmTone>> = {
  ADDED: 'success',
  DUPLICATE: 'warning',
  NOT_QUALIFIED: 'warning',
  SKIPPED: 'default',
  FAILED: 'error',
};

/** The kind of public page a candidate was found on, and what a discovery searches. */
export const CRM_SOURCE_KIND_KEY: Readonly<Record<string, string>> = {
  INSTAGRAM: 'crm.leadResearch.sourceInstagram',
  GOOGLE_MAPS: 'crm.leadResearch.sourceGoogleMaps',
  WEB: 'crm.leadResearch.sourceWeb',
};

export const CRM_DISCOVERY_STATUS_KEY: Readonly<Record<string, string>> = {
  RUNNING: 'crm.leadResearch.jobRunning',
  COMPLETED: 'crm.leadResearch.jobCompleted',
  FAILED: 'crm.leadResearch.jobFailed',
  CANCELLED: 'crm.leadResearch.jobCancelled',
};

export const CRM_DISCOVERY_STATUS_TONE: Readonly<Record<string, CrmTone>> = {
  RUNNING: 'info',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
};

/** Every count a discovery keeps, in the order both surfaces show them. */
export const CRM_DISCOVERY_STATS = [
  { key: 'found', labelKey: 'crm.leadResearch.statFound' },
  { key: 'saved', labelKey: 'crm.leadResearch.statSaved' },
  { key: 'qualifying', labelKey: 'crm.leadResearch.statQualifying' },
  { key: 'duplicates', labelKey: 'crm.leadResearch.statDuplicates' },
  { key: 'already_queued', labelKey: 'crm.leadResearch.statAlreadyQueued' },
  { key: 'refused', labelKey: 'crm.leadResearch.statRefused' },
] as const;

/** A value's copy, or the raw value when the server sends one this build does not know yet. */
export const crmLabelOf = (
  t: (key: string) => string,
  map: Readonly<Record<string, string>>,
  value: string | null | undefined,
): string => {
  const key = value ? map[value] : undefined;
  return key ? t(key) : (value ?? '');
};

/**
 * The copy for the discovery refusals the server names by code; null for
 * everything else, which keeps the server's own reason (limits, a job still
 * running).
 */
export function crmDiscoveryErrorKey(code: unknown): string | null {
  if (code === 'NOT_CONFIGURED') return 'crm.leadResearch.notConfiguredBody';
  if (code === 'FORBIDDEN') return 'crm.leadResearch.cancelForbidden';
  return null;
}

/** Up to two decimals, the precision scores are stored at. */
export const crmCandidatePoints = (value: number): string => String(Math.round(value * 100) / 100);

interface NamedKey {
  key: string;
  name: string;
}

/** Criterion and item names by key: evidence is stored against either. */
export function crmCandidateItemNames(
  criteria: readonly (NamedKey & { items: readonly NamedKey[] })[] | null | undefined,
): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  for (const criterion of criteria ?? []) {
    names.set(criterion.key, criterion.name);
    for (const item of criterion.items) names.set(item.key, item.name);
  }
  return names;
}

/** A candidate's first phone and email, with how many more of either there are. */
export function crmCandidateContacts(row: { phones: readonly string[]; emails: readonly string[] }) {
  const [phone, ...otherPhones] = row.phones;
  const [email, ...otherEmails] = row.emails;
  return { phone: phone ?? null, email: email ?? null, more: otherPhones.length + otherEmails.length };
}

/** A candidate's Instagram as it reads and the profile to open; null when neither the link nor the handle was found. */
export function crmCandidateInstagram(row: {
  instagram_handle?: string | null;
  instagram_url?: string | null;
}): { label: string; href: string } | null {
  const { instagram_handle: handle, instagram_url: url } = row;
  if (!handle) return url ? { label: url, href: url } : null;
  return { label: `@${handle}`, href: url || `https://www.instagram.com/${encodeURIComponent(handle)}/` };
}
