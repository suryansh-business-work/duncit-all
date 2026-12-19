import type { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { crmService } from '@modules/crm/crm/crm.service';
import { prospectLeadService } from '@modules/crm/prospectLead/prospectLead.service';
import { findLeadDuplicates, type LeadDuplicateMatch } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { loadLead, leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { leadStatusService } from '@modules/crm/leadStage/leadStage.status';
import { inSequence } from '@utils/in-sequence';
import { auditStrategic } from './strategic.access';
import { LEAD_TYPE_OF, STRATEGIC_CRM_FLAG, STRATEGIC_TYPES, type StrategicType } from './strategic.constants';
import { activityNote, fillBlanks, mapsLink, writableLead } from './strategic.crm';
import { linkLead, syncPartnerRows } from './strategic.entities';
import { StrategicCompletionModel, StrategicEntityModel, StrategicSettingsModel, type StrategicCompletionDoc } from './strategic.model';
import { loadPartners, onboardedIds, partnerContacts, type PartnerContact, type PartnerRecord } from './strategic.partners';
import { leadTurn } from './strategic.turn';

/**
 * When a host, venue or community finishes onboarding, its CRM lead is closed
 * as won and tied to the partner, or one is created if the CRM never had it.
 *
 * Approvals happen in several places, so nothing is hooked into them: a sweep
 * notices each newly approved partner and files one completion for it (the
 * unique key), and the completions are worked off with retries. A repeated
 * approval, two servers, or a crash half way all end in the same one lead.
 *
 * Partners approved before this existed are filed as BASELINE and left alone.
 */

const LOG = 'strategic';
const MAX_ATTEMPTS = 8;
const PER_RUN = 20;
const SYSTEM = { id: null, name: 'Duncit' };
const DUPLICATE_KEY = 11000;

const codeOf = (error: unknown) => (error as { code?: number }).code;

/** File every approved partner not seen before; returns how many are waiting to be linked. */
export async function noticeCompletions(now = new Date()): Promise<number> {
  const settings = await StrategicSettingsModel.findOneAndUpdate({ key: 'default' }, { $setOnInsert: { key: 'default' } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<{ baseline_at?: Date | null }>();
  const first = !settings?.baseline_at;
  const counts = await inSequence(STRATEGIC_TYPES, async (entity_type) => {
    const [approved, known] = await Promise.all([onboardedIds(entity_type), StrategicCompletionModel.find({ entity_type }).distinct('partner_id')]);
    const seen = new Set(known.map(String));
    const fresh = approved.filter((id) => !seen.has(id));
    if (fresh.length === 0) return 0;
    const rows = fresh.map((partner_id) => ({ entity_type, partner_id, status: first ? 'BASELINE' : 'PENDING', completed_at: first ? null : now, next_attempt_at: now }));
    await StrategicCompletionModel.insertMany(rows, { ordered: false }).catch((error: unknown) => {
      // Another server filed some of them a moment ago.
      if (codeOf(error) !== DUPLICATE_KEY) throw error;
    });
    return fresh.length;
  });
  if (first) await StrategicSettingsModel.updateOne({ key: 'default' }, { $set: { baseline_at: now } });
  return first ? 0 : counts.reduce((sum, count) => sum + count, 0);
}

interface Outcome {
  status: 'LINKED' | 'CREATED' | 'REVIEW';
  lead_id: string | null;
  message: string;
}

const linkOf = (type: StrategicType, partner: PartnerRecord, completedAt: Date) => ({
  onboarded_partner: { type, partner_id: partner.id, user_id: partner.user_ids[0] ?? null, completed_at: completedAt, linked_at: new Date() },
});

type LeadSearch = { lead: StoredLead | null; matches: LeadDuplicateMatch[]; ambiguous: string[] };

const partnerOfLead = (lead: StoredLead | null) => (lead?.onboarded_partner as { partner_id?: string } | null | undefined)?.partner_id ?? null;

/** The one lead this partner was worked as: already tied to it, or of its kind with its phone or email. */
async function findLead(type: StrategicType, partner: PartnerRecord, contacts: readonly PartnerContact[]): Promise<LeadSearch> {
  const kind = LEAD_TYPE_OF[type];
  const [tied] = await leadModel(kind).find({ 'onboarded_partner.partner_id': partner.id }).sort({ _id: 1 }).limit(1).lean();
  const matches = await findLeadDuplicates({ contacts: contacts.map((row) => ({ mobile_number: row.phone, email: row.email })) });
  if (tied) return { lead: tied, matches, ambiguous: [] };
  const entity = await StrategicEntityModel.findOne({ entity_type: type, partner_id: partner.id }).select('lead_id').lean<{ lead_id?: string | null }>();
  const known = entity?.lead_id ? await loadLead(kind, entity.lead_id) : null;
  if (known && !partnerOfLead(known)) return { lead: known, matches, ambiguous: [] };
  const ids = [...new Set(matches.filter((match) => match.entity_type === kind).map((match) => match.lead_id))];
  const leads = (await Promise.all(ids.map((id) => loadLead(kind, id)))).filter((lead): lead is StoredLead => lead !== null && !partnerOfLead(lead));
  return { lead: leads.length === 1 ? leads[0] : null, matches, ambiguous: leads.length > 1 ? leads.map((lead) => String(lead._id)) : [] };
}

const contactRows = (contacts: readonly PartnerContact[]) =>
  contacts.filter((row) => row.phone || row.email).map((row) => ({ name: row.name, role: row.role, mobile_number: row.phone, whatsapp_number: row.whatsapp, email: row.email }));

/** The same person's account and onboarding form usually say the same thing once each. */
export function distinctContacts(contacts: readonly PartnerContact[]): PartnerContact[] {
  const seen = new Set<string>();
  return contacts.filter((row) => {
    const keys = [row.phone.replaceAll(/\D/g, '').slice(-10), row.email.trim().toLowerCase()].filter(Boolean);
    const fresh = keys.some((key) => !seen.has(key));
    for (const key of keys) seen.add(key);
    return fresh;
  });
}

/** What the partner told Duncit that the lead has a column for. */
function partnerFields(type: StrategicType, partner: PartnerRecord, contacts: readonly PartnerContact[]): Record<string, unknown> {
  const shared = {
    super_category_id: partner.super_category_id,
    city: partner.city,
    area: partner.area,
    contacts: contactRows(contacts),
    ...(type === 'COMMUNITY' ? {} : { category_ids: partner.main_category_ids, sub_category_ids: partner.sub_category_ids }),
  };
  if (type !== 'VENUE') return shared;
  const map_link = partner.point ? mapsLink(partner.point.lat, partner.point.lng) : '';
  return { ...shared, full_address: partner.address, capacity_max: partner.capacity, amenities: partner.amenities, map_link };
}

const NAME_FIELD = { HOST: 'host_name', VENUE: 'venue_name', COMMUNITY: 'community_name' } as const;

/** Close the lead as won by its own pipeline's rules; the reason when it may not move. */
async function markWon(type: StrategicType, leadId: string): Promise<string> {
  const kind = LEAD_TYPE_OF[type];
  const [won] = (await leadStageService.outcomeNames(kind)).won;
  if (!won) return 'This lead type has no Won stage, so its stage was left as it is.';
  try {
    await leadStatusService.set(kind, leadId, won);
    return '';
  } catch (error) {
    if ((error as GraphQLError).extensions?.reason === 'STATUS_CHANGED') throw error;
    return `Its stage was left as it is: ${(error as Error).message}`;
  }
}

async function linkExisting(type: StrategicType, partner: PartnerRecord, contacts: readonly PartnerContact[], lead: StoredLead, completedAt: Date): Promise<Outcome> {
  const kind = LEAD_TYPE_OF[type];
  const id = String(lead._id);
  const fresh = partnerOfLead(lead) === null;
  if (fresh) {
    const tied = await writableLead(kind).updateOne({ _id: id, 'onboarded_partner.partner_id': null }, { $set: linkOf(type, partner, completedAt) });
    if (tied.modifiedCount === 0) throw new Error('The lead was linked to another partner a moment ago.');
  }
  // A phone another lead owns is not copied in: the CRM keeps each number on one lead.
  const reachable = (lead.contacts ?? []).some((row) => row.mobile_number || row.email);
  const { contacts: rows, ...fields } = partnerFields(type, partner, contacts);
  const filled = await fillBlanks(kind, id, Object.entries(reachable ? fields : { ...fields, contacts: rows }).map(([field, value]) => ({ field, value })));
  const stage = await markWon(type, id);
  if (fresh) {
    const details = [`${partner.name} finished onboarding and this lead is now linked to the partner.`, filled.length > 0 ? `Filled: ${filled.join(', ')}.` : '', stage].filter(Boolean).join(' ');
    await writableLead(kind).updateOne({ _id: id }, { $push: { activity_log: activityNote('Onboarding completed', details) } });
  }
  return { status: 'LINKED', lead_id: id, message: stage };
}

/** Contacts no other lead owns; the CRM allows each phone and email on one lead only. */
function freeContacts(contacts: readonly PartnerContact[], matches: readonly LeadDuplicateMatch[]): PartnerContact[] {
  const taken = new Set(matches.map((match) => match.value));
  return contacts.map((row) => ({ ...row, phone: taken.has(row.phone.trim()) ? '' : row.phone, email: taken.has(row.email.trim()) ? '' : row.email }));
}

async function createWon(type: StrategicType, partner: PartnerRecord, contacts: readonly PartnerContact[], matches: readonly LeadDuplicateMatch[], completedAt: Date): Promise<Outcome> {
  const kind = LEAD_TYPE_OF[type];
  const [won] = (await leadStageService.outcomeNames(kind)).won;
  const shared = matches.length > 0 ? ` Contact details already on ${matches[0].lead_name || 'another lead'} were left out.` : '';
  const note = `Created because ${partner.name} finished onboarding and had no CRM lead.${shared}`;
  const input = {
    ...partnerFields(type, partner, freeContacts(contacts, matches)),
    [NAME_FIELD[type]]: partner.name,
    ...(type === 'VENUE' ? { city: partner.city || 'Unknown', full_address: partner.address || partner.city || 'Unknown' } : {}),
    lead_source: 'Partner',
    ...(won ? { lead_status: won } : {}),
    activity_log: [activityNote('Onboarding completed', note)],
    ...linkOf(type, partner, completedAt),
  };
  let created: { id?: unknown } | null | undefined;
  if (type === 'VENUE') created = await crmService.createVenueLead(input);
  else if (type === 'HOST') created = await crmService.createHostLead(input);
  else created = await prospectLeadService.create('COMMUNITY_LEAD', input);
  return { status: 'CREATED', lead_id: String(created?.id), message: shared.trim() };
}

/** Tie the partner to its lead, or make the lead; nothing else may make one in between. */
async function settleLead(type: StrategicType, partner: PartnerRecord, completedAt: Date): Promise<Outcome> {
  const contacts = distinctContacts(await partnerContacts(type, partner));
  const { lead, matches, ambiguous } = await findLead(type, partner, contacts);
  if (ambiguous.length > 0) return { status: 'REVIEW', lead_id: null, message: `Several CRM leads could be this partner: ${ambiguous.join(', ')}. Merge them, then sync again.` };
  return lead ? linkExisting(type, partner, contacts, lead, completedAt) : createWon(type, partner, contacts, matches, completedAt);
}

async function complete(row: StrategicCompletionDoc): Promise<Outcome> {
  const type = row.entity_type as StrategicType;
  const [partner] = await loadPartners(type, [row.partner_id]);
  if (partner?.status !== 'ONBOARDED') return { status: 'REVIEW', lead_id: null, message: 'This partner is not onboarded.' };
  const outcome = await leadTurn(() => settleLead(type, partner, row.completed_at ?? row.created_at));
  if (outcome.status === 'REVIEW') return outcome;
  await syncPartnerRows(type, [partner.id]);
  const entity = await linkLead(type, partner.id, String(outcome.lead_id));
  const { result } = await leadQualityService.score(LEAD_TYPE_OF[type], String(outcome.lead_id), { trigger: 'RESEARCH', actor: SYSTEM });
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { quality_score: result.score, qualification: result.qualification } });
  await auditStrategic(SYSTEM, 'SYSTEM', { action: 'ONBOARDING_SYNC', entity_id: String(entity._id), detail: `${outcome.status} ${LEAD_TYPE_OF[type]} ${outcome.lead_id}. ${outcome.message}` });
  return outcome;
}

/** Work one completion; a failure is kept with its reason and tried again later, less and less often. */
export async function workCompletion(row: StrategicCompletionDoc): Promise<StrategicCompletionDoc['status']> {
  try {
    const { status, lead_id, message } = await complete(row);
    await StrategicCompletionModel.updateOne({ _id: row._id }, { $set: { status, lead_id, message } });
    return status;
  } catch (error) {
    const status = row.attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING';
    logs.server.warn(LOG, 'completion', { error, entity_type: row.entity_type, partner_id: row.partner_id, attempts: row.attempts });
    await StrategicCompletionModel.updateOne({ _id: row._id }, { $set: { status, message: (error as Error).message.slice(0, 300) } });
    return status;
  }
}

/** Claim the next completion that is due. The claim moves its next attempt on, so two servers never work one. */
async function claim(now: Date): Promise<StrategicCompletionDoc | null> {
  const due = await StrategicCompletionModel.findOne({ status: 'PENDING', next_attempt_at: { $lte: now } }).sort({ next_attempt_at: 1 }).lean<StrategicCompletionDoc>();
  if (!due) return null;
  const waitMinutes = 2 ** Math.min(due.attempts + 1, 8);
  return StrategicCompletionModel.findOneAndUpdate(
    { _id: due._id, attempts: due.attempts, status: 'PENDING' },
    { $inc: { attempts: 1 }, $set: { next_attempt_at: new Date(now.getTime() + waitMinutes * 60_000) } },
    { new: true }
  ).lean<StrategicCompletionDoc>();
}

export async function syncCompletions(now = new Date()): Promise<number> {
  await noticeCompletions(now);
  if (!(await isFeatureEnabled(STRATEGIC_CRM_FLAG))) return 0;
  const workFrom = async (worked: number): Promise<number> => {
    const row = worked < PER_RUN ? await claim(now) : null;
    if (!row) return worked;
    await workCompletion(row);
    return workFrom(worked + 1);
  };
  return workFrom(0);
}

/** "Sync to CRM" on a partner: do it now, whether it failed, needs review or was onboarded long ago. */
export async function syncPartnerNow(type: StrategicType, partnerId: string): Promise<StrategicCompletionDoc> {
  const now = new Date();
  const row = (await StrategicCompletionModel.findOneAndUpdate(
    { entity_type: type, partner_id: partnerId },
    { $setOnInsert: { completed_at: now }, $set: { next_attempt_at: new Date(now.getTime() + 5 * 60_000), attempts: 1, status: 'PENDING' } },
    { upsert: true, new: true }
  ).lean<StrategicCompletionDoc>()) as StrategicCompletionDoc;
  await workCompletion(row);
  return (await StrategicCompletionModel.findById(row._id).lean<StrategicCompletionDoc>()) as StrategicCompletionDoc;
}
