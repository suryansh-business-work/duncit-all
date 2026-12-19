import { LeadCandidateModel, type LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { leadFacts, leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import type { SideFacts } from './strategic.compatibility';
import { RECORD_LEAD_TYPE, type LocationPrecision, type StrategicCrmStatus, type StrategicType } from './strategic.constants';
import type { StrategicEntityDoc, StrategicEvent } from './strategic.model';
import { duncitHistory, historyKeyOf, loadPartners, partnerContacts, type PartnerHistory, type PartnerRecord } from './strategic.partners';

/**
 * Everything known about one host, venue or community, gathered from wherever
 * it lives: the partner record and its completed pods, the CRM lead, the Lead
 * Research candidate, and the facts research proved. A partner's own answer
 * wins over the CRM's, and the CRM's over what was read on the web.
 */

export interface StrategicProfile {
  entity: StrategicEntityDoc;
  type: StrategicType;
  partner: PartnerRecord | null;
  history: PartnerHistory | null;
  lead: StoredLead | null;
  candidate: LeadCandidateDoc | null;
}

const refs = (entities: readonly StrategicEntityDoc[], key: 'partner_id' | 'lead_id' | 'candidate_id') =>
  entities.map((entity) => entity[key]).filter((id): id is string => Boolean(id));

const byId = <T extends { _id: unknown }>(rows: readonly T[]) => new Map(rows.map((row) => [String(row._id), row]));

async function profilesOfType(type: StrategicType, entities: readonly StrategicEntityDoc[]): Promise<StrategicProfile[]> {
  const leadIds = refs(entities, 'lead_id');
  // A candidate already added to the CRM is read as its lead.
  const candidateIds = refs(entities.filter((entity) => !entity.lead_id), 'candidate_id');
  const [partners, leads, candidates] = await Promise.all([
    loadPartners(type, refs(entities, 'partner_id')),
    leadModel(RECORD_LEAD_TYPE[type]).find({ _id: { $in: leadIds } }).sort({ _id: 1 }).limit(Math.max(leadIds.length, 1)).lean(),
    LeadCandidateModel.find({ _id: { $in: candidateIds } }).lean<LeadCandidateDoc[]>(),
  ]);
  const history = await duncitHistory(type, partners.map((partner) => historyKeyOf(type, partner)));
  const partnerOf = new Map(partners.map((partner) => [partner.id, partner]));
  const [leadOf, candidateOf] = [byId(leads), byId(candidates)];
  return entities.map((entity) => {
    const partner = partnerOf.get(entity.partner_id ?? '') ?? null;
    return {
      entity,
      type,
      partner,
      history: partner ? (history.get(historyKeyOf(type, partner)) ?? null) : null,
      lead: leadOf.get(entity.lead_id ?? '') ?? null,
      candidate: entity.lead_id ? null : (candidateOf.get(entity.candidate_id ?? '') ?? null),
    };
  });
}

/** Profiles for many entities in one round of queries per type, in the order given. */
export async function loadProfiles(entities: readonly StrategicEntityDoc[]): Promise<StrategicProfile[]> {
  const types = [...new Set(entities.map((entity) => entity.entity_type as StrategicType))];
  const loaded = (await Promise.all(types.map((type) => profilesOfType(type, entities.filter((entity) => entity.entity_type === type))))).flat();
  const found = new Map(loaded.map((profile) => [String(profile.entity._id), profile]));
  return entities.map((entity) => found.get(String(entity._id)) as StrategicProfile);
}

export const loadProfile = async (entity: StrategicEntityDoc): Promise<StrategicProfile> => (await loadProfiles([entity]))[0];

/* ------------------------------ identity ------------------------------ */

export interface PublicIdentity {
  phones: string[];
  emails: string[];
  website: string;
  instagram: string;
}

/** The ways this entity can be recognised on a public page. */
export function identityOf(profile: StrategicProfile): PublicIdentity {
  if (profile.lead) {
    const facts = leadFacts(RECORD_LEAD_TYPE[profile.type], profile.lead);
    return { phones: facts.phones, emails: facts.emails, website: facts.website, instagram: facts.instagram_handle };
  }
  const { candidate } = profile;
  return { phones: candidate?.phones ?? [], emails: candidate?.emails ?? [], website: candidate?.website ?? '', instagram: candidate?.instagram_handle ?? '' };
}

/* -------------------------------- scoring ----------------------------- */

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);
const firstNumber = (...values: unknown[]): number | null => values.map(num).find((value) => value !== null) ?? null;

/** The largest amount in a typed range: "5,000 - 10k" is 10000; null when it names none. */
export function largestAmount(text: unknown): number | null {
  if (typeof text !== 'string') return null;
  const amounts = [...text.replaceAll(',', '').matchAll(/(\d+(?:\.\d+)?)\s*(k\b)?/gi)].map(([, digits, thousands]) => Number(digits) * (thousands ? 1000 : 1));
  const largest = Math.max(0, ...amounts);
  return largest > 0 ? largest : null;
}

const SESSION_MODELS = new Set(['Hourly', 'Half Day', 'Full Day']);

/** A lead's typed charge, read by what the lead says it is charged for. */
function leadCharges(lead: StoredLead | null): { session: number | null; person: number | null } {
  const models = Array.isArray(lead?.pricing_models) ? (lead.pricing_models as string[]) : [];
  const charge = num(lead?.expected_charges);
  const session = models.some((model) => SESSION_MODELS.has(model));
  return { session: session ? charge : null, person: !session && models.includes('Per Head') ? charge : null };
}

export const eventsProven = (profile: StrategicProfile): StrategicEvent[] => profile.entity.facts?.events ?? [];

export const completedEvents = (profile: StrategicProfile): number =>
  (profile.history?.completed ?? 0) + eventsProven(profile).filter((event) => event.state === 'COMPLETED').length;

export function pricingOf(profile: StrategicProfile) {
  const facts = profile.entity.facts;
  const lead = leadCharges(profile.lead);
  return {
    ticket_price: firstNumber(profile.history?.avg_ticket_price, facts?.avg_ticket_price),
    per_person_price: firstNumber(profile.partner?.price_per_person, lead.person, facts?.per_person_price),
    session_cost: firstNumber(profile.partner?.session_cost, lead.session, facts?.hourly_charge, facts?.minimum_spend),
    hourly_charge: num(facts?.hourly_charge),
    minimum_spend: num(facts?.minimum_spend),
    budget_max: largestAmount(profile.lead?.budget_range),
  };
}

export function capacityOf(profile: StrategicProfile): { min: number | null; max: number | null } {
  const { partner, lead, history, entity } = profile;
  if (profile.type !== 'VENUE') return { min: null, max: firstNumber(history?.largest_audience, lead?.past_attendees, largestAmount(lead?.expected_audience_size)) };
  return { min: firstNumber(lead?.capacity_min, entity.facts?.capacity_min), max: firstNumber(partner?.capacity, lead?.capacity_max, entity.facts?.capacity_max) };
}

export function hasContact(profile: StrategicProfile): boolean {
  const identity = identityOf(profile);
  // Onboarding refuses a partner who leaves no phone and no email.
  return profile.partner !== null || identity.phones.length > 0 || identity.emails.length > 0;
}

export function sideOf(profile: StrategicProfile): SideFacts {
  const { entity, type } = profile;
  const pricing = pricingOf(profile);
  const capacity = capacityOf(profile);
  return {
    type,
    super_category_id: entity.super_category_id ?? null,
    category_ids: entity.category_ids,
    topics: entity.topics,
    completed_events: completedEvents(profile),
    precision: (entity.place?.precision as LocationPrecision | undefined) ?? null,
    price_per_person: type === 'VENUE' ? pricing.per_person_price : pricing.ticket_price,
    session_cost: type === 'VENUE' ? pricing.session_cost : null,
    budget_max: type === 'VENUE' ? null : pricing.budget_max,
    size_min: capacity.min,
    size_max: capacity.max,
    has_contact: hasContact(profile),
    // An onboarded partner is booked on Duncit itself.
    has_booking: entity.onboarding_status === 'ONBOARDED' || (entity.facts?.booking_links.length ?? 0) > 0,
  };
}

/* ------------------------------- standing ----------------------------- */

/** "New" only in the results of the research that added the lead; everywhere else it is a lead like any other. */
export function crmStatusOf(entity: StrategicEntityDoc, jobId: string | null = null): StrategicCrmStatus {
  if (entity.onboarding_status !== 'NOT_ONBOARDED') return 'ONBOARDED';
  if (entity.lead_id) return jobId !== null && entity.added_job_id === jobId ? 'NEW' : 'EXISTING';
  return 'PENDING';
}

export const leadUrlOf = (entity: StrategicEntityDoc): string | null => (entity.lead_id ? leadPageUrl(RECORD_LEAD_TYPE[entity.entity_type], entity.lead_id) : null);

const PARTNER_PAGES: Readonly<Record<StrategicType, (id: string) => string | null>> = {
  HOST: (id) => consoleUrl('onboarding', `/hosts/${id}`),
  VENUE: (id) => consoleUrl('onboarding', `/venues/${id}`),
  COMMUNITY: (id) => consoleUrl('clubs', `/clubs/${id}`),
};

export const partnerUrlOf = (entity: Pick<StrategicEntityDoc, 'entity_type' | 'partner_id'>): string | null => (entity.partner_id ? PARTNER_PAGES[entity.entity_type as StrategicType](entity.partner_id) : null);

/** This record as the anchor, in the Onboarding portal. */
export const strategicUrlOf = (entity: StrategicEntityDoc): string | null => {
  // consoleUrl takes a path only: a "?" inside it would be escaped.
  const page = consoleUrl('onboarding', '/strategic-onboarding');
  return page && `${page}?anchor=${String(entity._id)}`;
};

/* -------------------------------- contact ----------------------------- */

export type ContactSource = 'PARTNER' | 'CRM' | 'RESEARCH';

export interface StrategicContactRow {
  name: string;
  role: string;
  phone: string;
  email: string;
  whatsapp: string;
  whatsapp_verified: boolean;
  source: ContactSource;
  source_url: string;
}

interface LeadContactRow {
  name?: string | null;
  role?: string | null;
  mobile_number?: string | null;
  whatsapp_number?: string | null;
  email?: string | null;
}

const useful = (row: Pick<StrategicContactRow, 'phone' | 'email' | 'whatsapp'>) => Boolean(row.phone || row.email || row.whatsapp);

function leadContacts(lead: StoredLead, url: string): StrategicContactRow[] {
  return ((lead.contacts ?? []) as LeadContactRow[]).map((row) => ({
    name: row.name ?? '',
    role: row.role ?? '',
    phone: row.mobile_number ?? '',
    email: row.email ?? '',
    whatsapp: row.whatsapp_number ?? '',
    whatsapp_verified: false,
    source: 'CRM',
    source_url: url,
  }));
}

function candidateContacts(candidate: LeadCandidateDoc): StrategicContactRow[] {
  const blank = { name: '', role: '', whatsapp: '', whatsapp_verified: false, source: 'RESEARCH' as const, source_url: candidate.sources[0]?.url ?? '' };
  const rows = Math.max(candidate.phones.length, candidate.emails.length);
  return Array.from({ length: rows }, (_, index) => ({ ...blank, phone: candidate.phones[index] ?? '', email: candidate.emails[index] ?? '' }));
}

/** Rows somebody can be reached by, each number and email once. */
export function distinctContacts(rows: readonly StrategicContactRow[]): StrategicContactRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = [row.phone.replaceAll(/\D/g, '').slice(-10), row.email.toLowerCase(), row.whatsapp.replaceAll(/\D/g, '').slice(-10)].join('|');
    if (!useful(row) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Every contact row with where it came from; the same number from a later source is not listed twice. */
export async function contactsOf(profile: StrategicProfile): Promise<StrategicContactRow[]> {
  const { partner, lead, candidate, entity } = profile;
  const rows: StrategicContactRow[] = [];
  if (partner) rows.push(...(await partnerContacts(profile.type, partner)).map((row) => ({ ...row, source: 'PARTNER' as const, source_url: partnerUrlOf(entity) ?? '' })));
  if (lead) rows.push(...leadContacts(lead, leadUrlOf(entity) ?? ''));
  if (candidate) rows.push(...candidateContacts(candidate));
  return distinctContacts(rows);
}
