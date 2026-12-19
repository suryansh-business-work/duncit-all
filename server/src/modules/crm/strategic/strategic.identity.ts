import type { GraphQLError } from 'graphql';
import { duplicatePhoneKey } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { distanceKm } from '@modules/platform/location/location.geo';
import { inSequence } from '@utils/in-sequence';
import { strategicTypeOf } from './strategic.crm';
import type { StrategicType } from './strategic.constants';
import { entityForCandidate, entityForLead, linkLead, pointOf, type Located } from './strategic.entities';
import type { StrategicEntityDoc } from './strategic.model';
import { loadPartners, partnerContacts } from './strategic.partners';
import { identityOf, loadProfiles, type StrategicProfile } from './strategic.profile';

/**
 * Deciding whether something research found is somebody Duncit already knows.
 *
 * A shared phone number or email is the same business. A shared website or
 * Instagram alone is not enough when the two sit at different addresses: those
 * are branches of one brand, and merging them would lose one. They are kept
 * apart and marked for a person to confirm.
 */

/** Two exact points further apart than this are two addresses. */
export const BRANCH_KM = 0.25;

const plain = (value: string) => value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const farApart = (one: Located | null, entity: StrategicEntityDoc): boolean => {
  const other = pointOf(entity);
  if (one?.place.precision !== 'EXACT' || entity.place?.precision !== 'EXACT' || !other) return false;
  return distanceKm(one.point, other) > BRANCH_KM;
};

/** Phone and email keys every onboarded partner in reach can be recognised by. */
export interface KnownPartner {
  entity: StrategicEntityDoc;
  keys: ReadonlySet<string>;
}

const keysOf = (phones: readonly string[], emails: readonly string[]) =>
  new Set([...phones.map(duplicatePhoneKey).filter(Boolean).map((key) => `phone:${key}`), ...emails.map((email) => email.trim().toLowerCase()).filter(Boolean).map((key) => `email:${key}`)]);

export async function knownPartners(entities: readonly StrategicEntityDoc[]): Promise<KnownPartner[]> {
  const partners = entities.filter((entity) => entity.partner_id);
  const types = [...new Set(partners.map((entity) => entity.entity_type as StrategicType))];
  const records = new Map<string, Awaited<ReturnType<typeof loadPartners>>[number]>();
  await inSequence(types, async (type) => {
    const rows = await loadPartners(type, partners.filter((entity) => entity.entity_type === type).map((entity) => String(entity.partner_id)));
    for (const row of rows) records.set(`${type}:${row.id}`, row);
  });
  return Promise.all(
    partners.map(async (entity) => {
      const record = records.get(`${entity.entity_type}:${entity.partner_id}`);
      const contacts = record ? await partnerContacts(entity.entity_type as StrategicType, record) : [];
      return { entity, keys: keysOf(contacts.flatMap((row) => [row.phone, row.whatsapp]), contacts.map((row) => row.email)) };
    })
  );
}

interface Contacts {
  phones?: readonly string[] | null;
  emails?: readonly string[] | null;
}

/** They answer on the same phone number or email address, which makes them one business. */
export function sameContact(one: Contacts, other: Contacts): boolean {
  const keys = keysOf(one.phones ?? [], one.emails ?? []);
  return [...keysOf(other.phones ?? [], other.emails ?? [])].some((key) => keys.has(key));
}

interface Sighting {
  type: StrategicType;
  name: string;
  phones: readonly string[];
  emails: readonly string[];
  located: Located | null;
}

/** The onboarded partner this is: one that answers on the same number or address, or the same name at the same spot. */
export function partnerSeen(sighting: Sighting, known: readonly KnownPartner[]): StrategicEntityDoc | null {
  const keys = keysOf(sighting.phones, sighting.emails);
  const ofType = known.filter((partner) => partner.entity.entity_type === sighting.type);
  const byContact = ofType.filter((partner) => [...keys].some((key) => partner.keys.has(key)));
  if (byContact.length === 1) return byContact[0].entity;
  const { located } = sighting;
  if (byContact.length > 1 || located?.place.precision !== 'EXACT') return null;
  const here = ofType.filter((partner) => pointOf(partner.entity) && plain(partner.entity.name) === plain(sighting.name) && !farApart(located, partner.entity));
  return here.length === 1 ? here[0].entity : null;
}

/** CRM leads that are really an onboarded partner join that partner's entity, so nobody is listed twice. */
export async function joinLeadsToPartners(leads: readonly StrategicEntityDoc[], known: readonly KnownPartner[]): Promise<StrategicEntityDoc[]> {
  const profiles: StrategicProfile[] = await loadProfiles(leads);
  return inSequence(profiles, async (profile) => {
    const { entity, type } = profile;
    const { phones, emails } = identityOf(profile);
    const partner = entity.partner_id ? null : partnerSeen({ type, name: entity.name, phones, emails, located: null }, known);
    return partner && !partner.lead_id && entity.lead_id ? await linkLead(type, String(partner.partner_id), entity.lead_id) : entity;
  });
}

const STRONG = /^(?:PHONE|EMAIL) /;

interface LeadMatch {
  entity: StrategicEntityDoc;
  strong: boolean;
}

/** A lead's entity; null when the lead was deleted, or moved to another kind, since it was matched. */
async function leadIfThere(type: StrategicType, leadId: string): Promise<StrategicEntityDoc | null> {
  try {
    return await entityForLead(type, leadId);
  } catch (error) {
    if ((error as GraphQLError).extensions?.code === 'NOT_FOUND') return null;
    throw error;
  }
}

/** The leads a candidate shares something with, as entities; contact matches first, its own kind first. */
async function leadMatches(type: StrategicType, candidate: LeadCandidateDoc): Promise<LeadMatch[]> {
  const byLead = new Map<string, { type: StrategicType; lead_id: string; strong: boolean }>();
  for (const row of candidate.duplicates) {
    const leadType = strategicTypeOf(row.entity_type);
    if (!leadType) continue;
    const before = byLead.get(row.lead_id);
    byLead.set(row.lead_id, { type: leadType, lead_id: row.lead_id, strong: Boolean(before?.strong) || STRONG.test(row.match) });
  }
  const rank = (row: { type: StrategicType; strong: boolean }) => (row.strong ? 0 : 2) + (row.type === type ? 0 : 1);
  const ordered = [...byLead.values()].sort((a, b) => rank(a) - rank(b));
  const found = await Promise.all(ordered.map(async (row) => ({ entity: await leadIfThere(row.type, row.lead_id), strong: row.strong })));
  return found.filter((match): match is LeadMatch => match.entity !== null);
}

/** The onboarded partner or CRM lead a candidate is already known as; null while it is nobody but itself. */
export async function knownAs(type: StrategicType, candidate: LeadCandidateDoc, known: readonly KnownPartner[]): Promise<StrategicEntityDoc | null> {
  const partner = partnerSeen({ type, name: candidate.name, phones: candidate.phones, emails: candidate.emails, located: null }, known);
  return partner ?? (await leadMatches(type, candidate))[0]?.entity ?? null;
}

export type SightingKind = 'PARTNER' | 'LEAD' | 'CANDIDATE' | 'BRANCH';

export interface Identified {
  entity: StrategicEntityDoc;
  kind: SightingKind;
}

function pendingNote(candidate: LeadCandidateDoc): string {
  const [shared] = candidate.duplicates;
  if (shared) return `Shares ${shared.match} with ${shared.lead_name || 'another CRM lead'}.`;
  if (candidate.crm_lead_id) return 'It was added to the CRM before and that lead is no longer there.';
  return 'Shares its website or Instagram with another record at a different address.';
}

/** Who a saved candidate is: a partner, a CRM lead, a possible branch of one, or somebody new. */
export async function identify(searched: StrategicType, candidate: LeadCandidateDoc, located: Located | null, known: readonly KnownPartner[], branch = false): Promise<Identified> {
  // Queued earlier as another kind: it stays what Lead Research says it is. Sellers and creators have no kind here.
  const queuedAs = strategicTypeOf(candidate.lead_type);
  const type = queuedAs ?? searched;
  const added = queuedAs && candidate.crm_lead_id ? await leadIfThere(type, candidate.crm_lead_id) : null;
  if (added) return { entity: added, kind: 'LEAD' };
  const partner = partnerSeen({ type, name: candidate.name, phones: candidate.phones, emails: candidate.emails, located }, known);
  if (partner) return { entity: partner, kind: 'PARTNER' };
  const matches = await leadMatches(type, candidate);
  const [best] = matches;
  if (best && (best.strong || !farApart(located, best.entity))) return { entity: best.entity, kind: 'LEAD' };
  const pending = branch || queuedAs === null || best !== undefined || candidate.duplicates.length > 0 || Boolean(candidate.crm_lead_id);
  const extra = { identity_pending: pending, identity_note: pending ? pendingNote(candidate) : '' };
  return { entity: await entityForCandidate(type, candidate, located, extra), kind: pending ? 'BRANCH' : 'CANDIDATE' };
}

