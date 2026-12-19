import { CRM_STAGE_TONES, type CrmStageTone } from './crm-lead-funnel';
import { strategicDistanceText, strategicPlaceText, type StrategicTranslate } from './strategic-network';

/**
 * Strategic Nearby Mapping for the screens: who Duncit already has around one
 * record, as the Onboarding and CRM portals and the CRM app word it.
 * Framework-free, and typed here because the native apps do not install
 * @duncit/gql-types.
 */

export const NEARBY_TYPES = ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'] as const;
export type NearbyType = (typeof NEARBY_TYPES)[number];
/** A seller can be the centre of a list, never on one. */
export type NearbyAnchorType = NearbyType | 'ECOMM';

export const NEARBY_TYPE_KEY: Readonly<Record<NearbyAnchorType, string>> = {
  HOST: 'strategic.types.HOST',
  VENUE: 'strategic.types.VENUE',
  CREATOR: 'strategic.types.CREATOR',
  COMMUNITY: 'strategic.types.COMMUNITY',
  ECOMM: 'strategic.types.ECOMM',
};

export const NEARBY_TYPE_TAB_KEY: Readonly<Record<NearbyType, string>> = {
  HOST: 'strategic.typeTabs.HOST',
  VENUE: 'strategic.typeTabs.VENUE',
  CREATOR: 'strategic.typeTabs.CREATOR',
  COMMUNITY: 'strategic.typeTabs.COMMUNITY',
};

/** The lead each type is in the CRM. */
export const NEARBY_LEAD_KIND = {
  HOST: 'HOST_LEAD',
  VENUE: 'VENUE_LEAD',
  CREATOR: 'CREATOR_LEAD',
  COMMUNITY: 'COMMUNITY_LEAD',
  ECOMM: 'ECOMM_LEAD',
} as const satisfies Record<NearbyAnchorType, string>;

/* ------------------------------- addresses ------------------------------ */

export const NEARBY_CENTRE_GROUPS = ['ONBOARDING', 'EVENT', 'CRM', 'INSTAGRAM'] as const;
export type NearbyCentreGroup = (typeof NEARBY_CENTRE_GROUPS)[number];

export const NEARBY_CENTRE_GROUP_KEY: Readonly<Record<NearbyCentreGroup, string>> = {
  ONBOARDING: 'strategic.nearby.groups.ONBOARDING',
  EVENT: 'strategic.nearby.groups.EVENT',
  CRM: 'strategic.nearby.groups.CRM',
  INSTAGRAM: 'strategic.nearby.groups.INSTAGRAM',
};

export const NEARBY_CENTRE_SOURCE_KEY = {
  REGISTERED_ADDRESS: 'strategic.nearby.sources.REGISTERED_ADDRESS',
  EVENT_VENUE: 'strategic.nearby.sources.EVENT_VENUE',
  CRM_PIN: 'strategic.nearby.sources.CRM_PIN',
  CRM_ADDRESS: 'strategic.nearby.sources.CRM_ADDRESS',
  CRM_AREA: 'strategic.nearby.sources.CRM_AREA',
  INSTAGRAM_BIO: 'strategic.nearby.sources.INSTAGRAM_BIO',
  INSTAGRAM_POST: 'strategic.nearby.sources.INSTAGRAM_POST',
} as const;
export type NearbyCentreSource = keyof typeof NEARBY_CENTRE_SOURCE_KEY;

export interface NearbyCentreLike {
  group: NearbyCentreGroup;
  source: NearbyCentreSource;
  label: string;
  address: string;
  city: string;
  uses: number;
}

/** The addresses to pick one from, by where they come from; a source without any is left out. */
export const nearbyCentreGroups = <T extends NearbyCentreLike>(options: readonly T[]): Array<{ group: NearbyCentreGroup; options: T[] }> =>
  NEARBY_CENTRE_GROUPS.map((group) => ({ group, options: options.filter((option) => option.group === group) })).filter(({ options: found }) => found.length > 0);

/** The address itself; a private one the reader may not see says so beside its city. */
export function nearbyCentreText(t: StrategicTranslate, { address, city }: Pick<NearbyCentreLike, 'address' | 'city'>): string {
  return address || [t('strategic.nearby.centre.private'), city].filter(Boolean).join(', ');
}

/** What an address is, and how often it was used: "Past event venue, 3 pods". */
export function nearbyCentreSourceText(t: StrategicTranslate, { source, uses }: Pick<NearbyCentreLike, 'source' | 'uses'>): string {
  const name = t(NEARBY_CENTRE_SOURCE_KEY[source]);
  if (uses < 1) return name;
  if (source === 'EVENT_VENUE') return t('strategic.nearby.centre.pods', { count: uses, vars: { source: name } });
  return source === 'INSTAGRAM_POST' ? t('strategic.nearby.centre.posts', { count: uses, vars: { source: name } }) : name;
}

/** What Instagram had to say, for the line under the addresses; '' when its addresses speak for themselves. */
export function nearbyInstagramText(t: StrategicTranslate, instagram: { handle: string; status: 'NONE' | 'READ' | 'UNREADABLE'; message: string }, found: boolean): string {
  if (instagram.status === 'NONE') return t('strategic.nearby.instagram.none');
  if (instagram.status === 'UNREADABLE') return t('strategic.nearby.instagram.unreadable', { vars: { handle: instagram.handle, reason: instagram.message || t('strategic.notKnown') } });
  return found ? '' : t('strategic.nearby.instagram.empty', { vars: { handle: instagram.handle } });
}

/* --------------------------------- rows --------------------------------- */

/** A lead's stage as the CRM names and colours it; a partner without a lead says it is not in the CRM. */
export function nearbyCrmStatus(t: StrategicTranslate, row: { crm_status: string; crm_tone: string }): { label: string; tone: CrmStageTone } {
  if (!row.crm_status) return { label: t('strategic.nearby.notInCrm'), tone: 'NEUTRAL' };
  return { label: row.crm_status, tone: CRM_STAGE_TONES.find((tone) => tone === row.crm_tone) ?? 'NEUTRAL' };
}

/** "Working: Asha" while somebody is on the lead, else who it belongs to; '' when it is nobody's. */
export function nearbyOwnerText(t: StrategicTranslate, row: { in_progress: boolean; assigned_to: string }): string {
  if (!row.in_progress) return row.assigned_to;
  return row.assigned_to ? t('strategic.nearby.workingBy', { vars: { name: row.assigned_to } }) : t('strategic.nearby.working');
}

/** The address, or its area and city. */
export const nearbyAddressText = (t: StrategicTranslate, row: { address: string; area: string; city: string }): string => row.address || strategicPlaceText(row) || t('strategic.notKnown');

/** "12 within 5 km. Hosts 3, venues 6, creators 1, communities 2". */
export function nearbyCountText(t: StrategicTranslate, map: { total: number; radius_km: number; hosts: number; venues: number; creators: number; communities: number }): string {
  const vars = { total: map.total, km: map.radius_km, hosts: map.hosts, venues: map.venues, creators: map.creators, communities: map.communities };
  return t('strategic.nearby.counts', { vars });
}

/** Where a person a PDF names stands: how far, and whether that is inside the circle. */
export function nearbyPdfPlaceText(t: StrategicTranslate, row: { distance_km?: number | null; inside_radius: boolean; in_list: boolean }): string {
  if (typeof row.distance_km !== 'number') return t('strategic.nearby.pdf.noPlace');
  const distance = strategicDistanceText(t, row.distance_km);
  if (row.in_list) return t('strategic.nearby.pdf.inList', { vars: { distance } });
  return t(row.inside_radius ? 'strategic.nearby.pdf.inside' : 'strategic.nearby.pdf.outside', { vars: { distance } });
}

/* --------------------------------- files -------------------------------- */

export const NEARBY_PDF_MAX_BYTES = 5 * 1024 * 1024;
const MB = 1024 * 1024;

/** Why a chosen file cannot be read; '' when it can. The server checks the bytes themselves. */
export function nearbyPdfProblem(t: StrategicTranslate, file: { name: string; type: string; size: number }): string {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return t('strategic.nearby.pdf.notPdf');
  return file.size > NEARBY_PDF_MAX_BYTES ? t('strategic.nearby.pdf.tooBig', { vars: { mb: NEARBY_PDF_MAX_BYTES / MB } }) : '';
}
