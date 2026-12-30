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

/* --------------------------------- views -------------------------------- */

/** Which of a list's records a screen is showing. */
export const NEARBY_VIEWS = ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY', 'ALL'] as const;
export type NearbyView = (typeof NEARBY_VIEWS)[number];

/** A list opens on the other side of the match: hosts around a venue, venues around a host. */
export function defaultNearbyView(anchor: NearbyAnchorType): NearbyView {
  if (anchor === 'VENUE') return 'HOST';
  return anchor === 'HOST' ? 'VENUE' : 'ALL';
}

/** The table filter a view stands for, which the map pins and a download follow too. */
export const nearbyViewFilters = (view: NearbyView): Array<{ field: string; op: 'eq'; value: string }> => (view === 'ALL' ? [] : [{ field: 'entity_type', op: 'eq', value: view }]);

/* ------------------------------- readiness ------------------------------ */

export const NEARBY_READINESS_LEVELS = 12;
/** Levels to a band, and so shades to a colour. */
const SHADES = 4;

export const NEARBY_BANDS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type NearbyBand = (typeof NEARBY_BANDS)[number];

export const NEARBY_BAND_KEY: Readonly<Record<NearbyBand, string>> = {
  LOW: 'strategic.nearby.readiness.bands.LOW',
  MEDIUM: 'strategic.nearby.readiness.bands.MEDIUM',
  HIGH: 'strategic.nearby.readiness.bands.HIGH',
};
export const NEARBY_BAND_HINT_KEY: Readonly<Record<NearbyBand, string>> = {
  LOW: 'strategic.nearby.readiness.bandHints.LOW',
  MEDIUM: 'strategic.nearby.readiness.bandHints.MEDIUM',
  HIGH: 'strategic.nearby.readiness.bandHints.HIGH',
};

const clampLevel = (level: number) => Math.min(Math.max(Math.round(level), 1), NEARBY_READINESS_LEVELS);

export function nearbyBand(level: number): NearbyBand {
  const at = clampLevel(level);
  if (at <= SHADES) return 'LOW';
  return at <= SHADES * 2 ? 'MEDIUM' : 'HIGH';
}

/** The palest of a band's four shades mixes in this much white, and each deeper one this much less, ending in black. */
const PALEST = -0.6;
const DEEPEN = 0.3;

export const NEARBY_LEVELS: readonly number[] = Array.from({ length: NEARBY_READINESS_LEVELS }, (_, index) => index + 1);

/** A theme colour written #rrggbb, lightened or deepened for one level. */
export function nearbyShade(level: number, colors: Readonly<Record<NearbyBand, string>>): string {
  const mix = PALEST + DEEPEN * ((clampLevel(level) - 1) % SHADES);
  const towards = mix < 0 ? 255 : 0;
  const base = colors[nearbyBand(level)].replace('#', '');
  const channel = (at: number) => {
    const from = Number.parseInt(base.slice(at, at + 2), 16);
    return Math.round(from + (towards - from) * Math.abs(mix))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(2)}${channel(4)}`;
}

export interface NearbyAreaLike {
  level: number;
  levels: number;
  hosts: number;
  venues: number;
  users: number;
  target_hosts: number;
  target_venues: number;
  target_users: number;
}

export const NEARBY_PILLARS = ['hosts', 'venues', 'users'] as const;
export type NearbyPillar = (typeof NEARBY_PILLARS)[number];

export const NEARBY_PILLAR_KEY: Readonly<Record<NearbyPillar, string>> = {
  hosts: 'strategic.nearby.readiness.hosts',
  venues: 'strategic.nearby.readiness.venues',
  users: 'strategic.nearby.readiness.users',
};
const PILLAR_TARGET = { hosts: 'target_hosts', venues: 'target_venues', users: 'target_users' } as const satisfies Record<NearbyPillar, keyof NearbyAreaLike>;

/** Each of the three with what it has and what it needs. */
export const nearbyPillars = (area: NearbyAreaLike) => NEARBY_PILLARS.map((pillar) => ({ pillar, count: area[pillar], target: area[PILLAR_TARGET[pillar]] }));

/** "Level 7 of 12, Partly ready". */
export const nearbyLevelText = (t: StrategicTranslate, area: Pick<NearbyAreaLike, 'level' | 'levels'>): string =>
  `${t('strategic.nearby.readiness.level', { vars: { level: area.level, levels: area.levels } })}, ${t(NEARBY_BAND_KEY[nearbyBand(area.level)])}`;

/** What still holds the zone back, or that nothing does. */
export function nearbyShortText(t: StrategicTranslate, area: NearbyAreaLike): string {
  const short = nearbyPillars(area).filter(({ count, target }) => count < target);
  if (short.length === 0) return t('strategic.nearby.readiness.allMet');
  return t('strategic.nearby.readiness.shortOf', { vars: { list: short.map(({ pillar }) => t(NEARBY_PILLAR_KEY[pillar])).join(', ') } });
}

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
