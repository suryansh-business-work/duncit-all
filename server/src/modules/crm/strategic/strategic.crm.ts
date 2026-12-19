import type { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { assertNoLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { leadUpdate } from '@modules/crm/leadGeo/leadGeo.place';
import { leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { contactsOf } from '@modules/crm/leadResearch/leadResearch.promote';
import { leadResearchService } from '@modules/crm/leadResearch/leadResearch.service';
import { inSequence } from '@utils/in-sequence';
import { LEAD_TYPE_OF, TYPE_OF_LEAD, type StrategicLeadType, type StrategicType } from './strategic.constants';
import { candidateBecameLead, entityForLead, pointOf } from './strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from './strategic.model';
import { completedEvents, type StrategicProfile } from './strategic.profile';
import { leadTurn } from './strategic.turn';

/**
 * Keeping the CRM in step with what research proves. New leads go in only
 * through the Lead Research queue's own approval (published quality score,
 * gates and duplicate check included), and an existing lead only ever has its
 * blanks filled: each write repeats "still blank" in its filter, so a value
 * somebody typed a moment ago always wins.
 */

const LOG = 'strategic';

export const strategicTypeOf = (leadType: string): StrategicType | null => TYPE_OF_LEAD[leadType as StrategicLeadType] ?? null;

interface Fill {
  field: string;
  value: unknown;
}

const BLANKS: ReadonlySet<unknown> = new Set([null, undefined, '']);
const isBlank = (value: unknown) => BLANKS.has(value) || (Array.isArray(value) && value.length === 0);

function blankFilter({ field, value }: Fill): Record<string, unknown> {
  if (Array.isArray(value)) return { $or: [{ [field]: null }, { [field]: { $size: 0 } }] };
  return { [field]: typeof value === 'string' ? { $in: [null, ''] } : null };
}

/** The link the CRM reads a lead's exact pin from. */
export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

function venueFills(entity: StrategicEntityDoc): Fill[] {
  const { facts, place } = entity;
  const point = pointOf(entity);
  return [
    { field: 'capacity_min', value: facts?.capacity_min },
    { field: 'capacity_max', value: facts?.capacity_max },
    { field: 'map_link', value: point && place?.precision === 'EXACT' ? mapsLink(point.lat, point.lng) : null },
  ];
}

/** What research proved that the lead has a column for. */
function factFills(profile: StrategicProfile): Fill[] {
  if (profile.type === 'VENUE') return venueFills(profile.entity);
  if (profile.type === 'COMMUNITY') return [{ field: 'member_count', value: profile.entity.facts?.member_count }];
  return [];
}

/** A charge only means something with what it is charged for, so both columns are filled together or not at all. */
function chargeFills(profile: StrategicProfile, lead: StoredLead): Fill[] {
  const { facts } = profile.entity;
  if (profile.type !== 'VENUE' || !isBlank(lead.expected_charges) || !isBlank(lead.pricing_models)) return [];
  if (facts?.hourly_charge) return [{ field: 'expected_charges', value: facts.hourly_charge }, { field: 'pricing_models', value: ['Hourly'] }];
  return facts?.per_person_price ? [{ field: 'expected_charges', value: facts.per_person_price }, { field: 'pricing_models', value: ['Per Head'] }] : [];
}

/** Public contacts the lead lacks, unless another lead already owns them. */
async function contactFills(leadType: StrategicLeadType, lead: StoredLead, candidate: LeadCandidateDoc | null): Promise<Fill[]> {
  if (!candidate) return [];
  const instagram = candidate.instagram_handle ? `https://www.instagram.com/${candidate.instagram_handle}/` : '';
  const reachable = (lead.contacts ?? []).some((row) => row.mobile_number || row.email);
  const wanted: Fill[] = [
    { field: 'website', value: candidate.website },
    { field: 'instagram_link', value: instagram },
    { field: 'contacts', value: reachable ? [] : contactsOf(candidate) },
  ].filter(({ field, value }) => isBlank(lead[field]) && !isBlank(value));
  const free = await Promise.all(
    wanted.map(async (fill) => {
      try {
        await assertNoLeadDuplicates({ [fill.field]: fill.value }, { entity_type: leadType, id: String(lead._id) });
        return true;
      } catch (error) {
        if ((error as GraphQLError).extensions?.code !== 'DUPLICATE_LEAD') throw error;
        return false;
      }
    })
  );
  return wanted.filter((_, index) => free[index]);
}

export const activityNote = (summary: string, text: string) => ({ type: 'NOTE', summary, body_text: text, body_html: '', status: '', target: '', created_by: null, created_at: new Date() });

interface FillModel {
  updateOne(filter: Record<string, unknown>, update: Record<string, unknown>): Promise<{ modifiedCount: number }>;
}
export const writableLead = (type: StrategicLeadType) => leadModel(type) as unknown as FillModel;

/** Fill blanks on a lead; returns the fields that were still blank and now are not. */
export async function fillBlanks(leadType: StrategicLeadType, leadId: string, fills: readonly Fill[]): Promise<string[]> {
  const wanted = fills.filter((row) => !isBlank(row.value));
  const changed = await inSequence(wanted, async (fill) => {
    const set = { [fill.field]: fill.value };
    const res = await writableLead(leadType).updateOne({ _id: leadId, ...blankFilter(fill) }, leadUpdate(set, set));
    return res.modifiedCount > 0;
  });
  return wanted.filter((_fill, index) => changed[index]).map((fill) => fill.field);
}

/** Give a lead what research proved, note it on its timeline, and score it again when anything changed. */
export async function enrichLead(profile: StrategicProfile, candidate: LeadCandidateDoc | null, actor: QualityActor): Promise<string[]> {
  const { lead, entity, type } = profile;
  if (!lead) return [];
  const leadType = LEAD_TYPE_OF[type];
  const id = String(lead._id);
  const filled = await fillBlanks(leadType, id, [...factFills(profile), ...chargeFills(profile, lead), ...(await contactFills(leadType, lead, candidate))]);
  if (type === 'HOST' && completedEvents(profile) > 0) {
    const res = await writableLead(leadType).updateOne({ _id: id, previous_events_hosted: { $ne: true } }, { $set: { previous_events_hosted: true } });
    if (res.modifiedCount > 0) filled.push('previous_events_hosted');
  }
  if (filled.length === 0) return filled;
  await writableLead(leadType).updateOne({ _id: id }, { $push: { activity_log: activityNote('Strategic Onboarding research', `Filled from public sources: ${filled.join(', ')}.`) } });
  const { result } = await leadQualityService.score(leadType, id, { trigger: 'RESEARCH', actor, external: true });
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { quality_score: result.score, qualification: result.qualification } });
  return filled;
}

export interface SyncOutcome {
  entity: StrategicEntityDoc;
  outcome: 'CREATED' | 'LINKED' | 'PENDING';
  message: string;
}

/**
 * Put one researched candidate into the CRM if, and only if, the published
 * Lead Quality Score calls it qualified and nobody in the CRM is the same.
 */
export async function syncCandidate(entity: StrategicEntityDoc, actor: QualityActor, jobId: string | null): Promise<SyncOutcome> {
  if (entity.lead_id) return { entity, outcome: 'LINKED', message: 'Already in the CRM.' };
  if (entity.identity_pending || !entity.candidate_id) return { entity, outcome: 'PENDING', message: entity.identity_note || 'Its identity still has to be confirmed.' };
  const { candidate_id } = entity;
  return leadTurn(() => addCandidate(entity, candidate_id, actor, jobId));
}

async function addCandidate(entity: StrategicEntityDoc, candidateId: string, actor: QualityActor, jobId: string | null): Promise<SyncOutcome> {
  const [answer] = await leadResearchService.approveCandidates([candidateId], actor, { allow_unqualified: false, note: 'Strategic Onboarding research' });
  if (answer.crm_lead_id) {
    const linked = await candidateBecameLead(entity, answer.crm_lead_id);
    if (answer.outcome === 'ADDED') await StrategicEntityModel.updateOne({ _id: linked._id }, { $set: { added_job_id: jobId } });
    return { entity: linked, outcome: answer.outcome === 'ADDED' ? 'CREATED' : 'LINKED', message: answer.message };
  }
  if (answer.outcome === 'FAILED') logs.server.warn(LOG, 'syncCandidate', { candidate_id: candidateId, message: answer.message, msg: 'the CRM did not take this candidate' });
  const twin = answer.outcome === 'DUPLICATE' ? await duplicateLead(entity) : null;
  return twin ? { entity: twin, outcome: 'LINKED', message: answer.message } : { entity, outcome: 'PENDING', message: answer.message };
}

/** The CRM lead a candidate turned out to be, when it is one lead of the same kind. */
async function duplicateLead(entity: StrategicEntityDoc): Promise<StrategicEntityDoc | null> {
  const type = entity.entity_type as StrategicType;
  const candidate = await leadResearchService.candidate(String(entity.candidate_id));
  const leads = [...new Set((candidate?.duplicates ?? []).filter((row) => row.entity_type === LEAD_TYPE_OF[type]).map((row) => row.lead_id))];
  if (leads.length !== 1) return null;
  await entityForLead(type, leads[0]);
  return candidateBecameLead(entity, leads[0]);
}
