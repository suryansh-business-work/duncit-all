import { isObjectIdOrHexString } from 'mongoose';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import type { CandidateInput } from '@modules/crm/leadResearch/leadResearch.candidate';
import { leadResearchService } from '@modules/crm/leadResearch/leadResearch.service';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { inSequence } from '@utils/in-sequence';
import { actorOfViewer, assertInCity, auditStrategic, isInCity, type AuditEntry, type StrategicViewer } from './strategic.access';
import { syncPartnerNow } from './strategic.completion';
import { DISCOVERY_FLAG, isStrategicType, LEAD_TYPE_OF, STRATEGIC_CRM_FLAG, STRATEGIC_TYPES, type CompatibilityWeights, type StrategicType } from './strategic.constants';
import { badInput, checkedConfig, notFound } from './strategic.config';
import { enrichLead, syncCandidate } from './strategic.crm';
import { distanceFrom } from './strategic.discover';
import { connect, entityById, entityForLead, refreshConnectionCounts, syncPartners } from './strategic.entities';
import { evidenceFor } from './strategic.evidence';
import { anchorIds, cancelResearch, jobById, jobViews, refreshResearch, researchHistory, retryResearch, startResearch } from './strategic.jobs';
import { resolveLocation } from './strategic.location';
import { StrategicEntityModel, StrategicScheduleModel, type StrategicEntityDoc, type StrategicJobDoc, type StrategicRelationDoc } from './strategic.model';
import { contactsOf, identityOf, loadProfile } from './strategic.profile';
import { saveSchedule, schedules, scheduleView } from './strategic.schedule';
import { relationBetween, saveWeights, scoreFrom, scorePair, scoringRules } from './strategic.score';
import { addRoutes } from './strategic.step';
import { compatibilityView, entityView, routeView } from './strategic.view';

/**
 * Everything the console, the CRM screens, the user pages and the MCP tools
 * ask of Strategic Onboarding. They all call these functions, so a rule here
 * holds everywhere.
 */

const oneJob = async (job: StrategicJobDoc) => (await jobViews([job]))[0];

/** Any record this person may see, or the refusal. */
export async function seenRecord(viewer: StrategicViewer, id: string): Promise<StrategicEntityDoc> {
  const entity = await entityById(id);
  assertInCity(viewer, entity);
  return entity;
}

/** The same for research, which knows hosts, venues and communities only. */
export async function seenEntity(viewer: StrategicViewer, id: string): Promise<StrategicEntityDoc> {
  const entity = await seenRecord(viewer, id);
  if (!isStrategicType(entity.entity_type)) throw notFound('Strategic record');
  return entity;
}

async function seenJob(viewer: StrategicViewer, id: string): Promise<StrategicJobDoc> {
  const job = await jobById(id);
  await seenEntity(viewer, job.anchor_id);
  return job;
}

export const auditFor = async (viewer: StrategicViewer, entry: AuditEntry): Promise<void> => auditStrategic(await actorOfViewer(viewer), viewer.via, entry);

/** Two different records this person may see. */
async function seenPair(viewer: StrategicViewer, anchorId: string, targetId: string): Promise<[StrategicEntityDoc, StrategicEntityDoc]> {
  if (anchorId === targetId) throw badInput('Pick two different records.');
  return [await seenEntity(viewer, anchorId), await seenEntity(viewer, targetId)];
}

async function connectionOf(anchor: StrategicEntityDoc, target: StrategicEntityDoc): Promise<StrategicRelationDoc> {
  const relation = await relationBetween(anchor, target);
  if (!relation) throw notFound('Connection');
  return relation;
}

/** Connect two records on the spot, with their distance, when no research ever did. */
async function ensureConnection(anchor: StrategicEntityDoc, target: StrategicEntityDoc): Promise<void> {
  if (await relationBetween(anchor, target)) return;
  await connect({ anchor, target, distance_km: distanceFrom(anchor, target), job_id: null });
  await refreshConnectionCounts([String(anchor._id), String(target._id)]);
}

interface SyncAnswer {
  entity_id: string;
  outcome: string;
  message: string;
}

/** Link, add (if the published score qualifies it) and fill one record that is not an onboarded partner. */
async function syncLeadOf(entity: StrategicEntityDoc, actor: QualityActor): Promise<SyncAnswer> {
  const candidate = entity.candidate_id ? await leadResearchService.candidate(entity.candidate_id) : null;
  const { entity: linked, outcome, message } = await syncCandidate(entity, actor, entity.last_job_id ?? null);
  const filled = await enrichLead(await loadProfile(linked), candidate, actor);
  const added = filled.length > 0 ? ` Filled: ${filled.join(', ')}.` : '';
  return { entity_id: String(linked._id), outcome, message: `${message}${added}` };
}

export const strategicService = {
  async entity(viewer: StrategicViewer, id: string) {
    return entityView(await seenEntity(viewer, id));
  },

  /* ------------------------------ research ------------------------------ */

  async resolveLocation(viewer: StrategicViewer, id: string, refresh: boolean) {
    const entity = await seenEntity(viewer, id);
    const answer = await resolveLocation(entity, { refresh, detail: `strategic location ${id}` });
    await auditFor(viewer, { action: 'RESOLVE_LOCATION', entity_id: id, detail: answer.located?.place.source ?? 'not found' });
    return { entity: entityView(answer.entity), resolved: answer.located !== null, notes: answer.notes };
  },

  async start(viewer: StrategicViewer, ids: readonly string[], input: unknown) {
    await assertFeatureEnabled(DISCOVERY_FLAG);
    const config = checkedConfig(input);
    const anchors = await Promise.all(anchorIds(ids).map((id) => seenEntity(viewer, id)));
    const actor = await actorOfViewer(viewer);
    const jobs = await startResearch(anchors, config, { user: viewer.user, actor });
    await inSequence(jobs, (job) =>
      auditStrategic(actor, viewer.via, { action: 'START_RESEARCH', entity_id: job.anchor_id, detail: `${config.radius_km} km, ${config.targets.join(', ')}` })
    );
    return jobViews(jobs);
  },

  async job(viewer: StrategicViewer, id: string) {
    return oneJob(await seenJob(viewer, id));
  },

  async history(viewer: StrategicViewer, anchorId: string, limit: number) {
    await seenEntity(viewer, anchorId);
    return jobViews(await researchHistory(anchorId, limit));
  },

  async cancel(viewer: StrategicViewer, id: string) {
    const job = await cancelResearch(await seenJob(viewer, id));
    await auditFor(viewer, { action: 'CANCEL_RESEARCH', entity_id: job.anchor_id, detail: id });
    return oneJob(job);
  },

  async retry(viewer: StrategicViewer, id: string) {
    await assertFeatureEnabled(DISCOVERY_FLAG);
    const job = await retryResearch(await seenJob(viewer, id), { user: viewer.user, actor: await actorOfViewer(viewer) });
    await auditFor(viewer, { action: 'RETRY_RESEARCH', entity_id: job.anchor_id, detail: id });
    return oneJob(job);
  },

  async refresh(viewer: StrategicViewer, anchorId: string, targetId: string | null) {
    await assertFeatureEnabled(DISCOVERY_FLAG);
    if (targetId) await ensureConnection(...(await seenPair(viewer, anchorId, targetId)));
    else await seenEntity(viewer, anchorId);
    const job = await refreshResearch(anchorId, { user: viewer.user, actor: await actorOfViewer(viewer) }, targetId);
    await auditFor(viewer, { action: 'REFRESH_RESEARCH', entity_id: anchorId, detail: targetId ?? 'all results' });
    return oneJob(job);
  },

  async schedules() {
    return (await schedules()).map(scheduleView);
  },

  async schedule(viewer: StrategicViewer, anchorId: string, everyDays: number, input: unknown) {
    await assertFeatureEnabled(DISCOVERY_FLAG);
    const anchor = await seenEntity(viewer, anchorId);
    const row = await saveSchedule(anchor, everyDays, checkedConfig(input), await actorOfViewer(viewer));
    await auditFor(viewer, { action: 'SCHEDULE_RESEARCH', entity_id: anchorId, detail: `every ${everyDays} days` });
    return scheduleView(row);
  },

  async deleteSchedule(viewer: StrategicViewer, id: string): Promise<boolean> {
    const row = isObjectIdOrHexString(id) ? await StrategicScheduleModel.findByIdAndDelete(id).lean() : null;
    if (!row) throw notFound('Schedule');
    await auditFor(viewer, { action: 'UNSCHEDULE_RESEARCH', entity_id: row.anchor_id });
    return true;
  },

  /* ------------------------------ contacts ------------------------------ */

  /** Opening a contact is recorded with who opened it before it is shown. */
  async contact(viewer: StrategicViewer, id: string) {
    const entity = await seenEntity(viewer, id);
    await auditFor(viewer, { action: 'VIEW_CONTACT', entity_id: id });
    const profile = await loadProfile(entity);
    const { website, instagram } = identityOf(profile);
    return {
      entity: entityView(entity),
      contacts: await contactsOf(profile),
      website,
      instagram_url: instagram ? `https://www.instagram.com/${instagram}/` : '',
      booking_links: [...(entity.facts?.booking_links ?? [])],
      last_verified_at: (entity.enriched_at ?? entity.synced_at ?? entity.updated_at).toISOString(),
    };
  },

  /* ------------------------------- scores ------------------------------- */

  async calculateCompatibility(viewer: StrategicViewer, anchorId: string, targetId: string) {
    const [anchor, target] = await seenPair(viewer, anchorId, targetId);
    await ensureConnection(anchor, target);
    await scorePair(await loadProfile(anchor), await loadProfile(target), await connectionOf(anchor, target), await scoringRules());
    return this.scoreEvidence(viewer, anchorId, targetId);
  },

  async scoreEvidence(viewer: StrategicViewer, anchorId: string, targetId: string) {
    const [anchor, target] = await seenPair(viewer, anchorId, targetId);
    const relation = await connectionOf(anchor, target);
    const evidence = await evidenceFor(targetId);
    return {
      anchor: entityView(anchor),
      target: entityView(target),
      distance_km: relation.distance_km ?? null,
      distance_approximate: relation.approximate,
      walking: routeView(relation.walking),
      driving: routeView(relation.driving),
      forward: compatibilityView(scoreFrom(relation, anchorId)),
      backward: compatibilityView(scoreFrom(relation, targetId)),
      matching_topics: [...relation.matching_topics],
      evidence: evidence.map(({ field, value, quote, source_url, source_type, read_at }) => ({ field, value, quote, source_url, source_type, read_at: read_at.toISOString() })),
    };
  },

  /** Walking and driving for one pair, asked for when it is opened on the map. */
  async route(viewer: StrategicViewer, anchorId: string, targetId: string) {
    const [anchor, target] = await seenPair(viewer, anchorId, targetId);
    await ensureConnection(anchor, target);
    const notes = await addRoutes(anchor, [targetId]);
    const relation = await connectionOf(anchor, target);
    return { distance_km: relation.distance_km ?? null, distance_approximate: relation.approximate, walking: routeView(relation.walking), driving: routeView(relation.driving), notes };
  },

  async settings() {
    const { weights, weights_version } = await scoringRules();
    return { ...weights, version: weights_version };
  },

  async saveSettings(viewer: StrategicViewer, weights: CompatibilityWeights) {
    const saved = await saveWeights(weights, await actorOfViewer(viewer));
    await auditFor(viewer, { action: 'UPDATE_WEIGHTS', detail: JSON.stringify(saved.weights) });
    return { ...saved.weights, version: saved.weights_version };
  },

  /* --------------------------------- CRM -------------------------------- */

  /** Put one record in step with the CRM now. */
  async syncCrm(viewer: StrategicViewer, id: string) {
    await assertFeatureEnabled(STRATEGIC_CRM_FLAG);
    const entity = await seenEntity(viewer, id);
    let answer: SyncAnswer;
    if (entity.partner_id && entity.onboarding_status === 'ONBOARDED') {
      const row = await syncPartnerNow(entity.entity_type as StrategicType, entity.partner_id);
      answer = { entity_id: id, outcome: row.status, message: row.message };
    } else {
      answer = await syncLeadOf(entity, await actorOfViewer(viewer));
    }
    await auditFor(viewer, { action: 'SYNC_CRM', entity_id: answer.entity_id, detail: `${answer.outcome}. ${answer.message}` });
    return { entity: entityView(await entityById(answer.entity_id)), outcome: answer.outcome, message: answer.message };
  },

  checkDuplicates(type: StrategicType, input: CandidateInput) {
    return leadResearchService.duplicateCheck(LEAD_TYPE_OF[type], input);
  },

  /** The record a CRM lead is, for its Strategic Network tab. Opening it starts no research. */
  async leadNetwork(viewer: StrategicViewer, type: StrategicType, leadId: string) {
    const entity = await entityForLead(type, leadId);
    assertInCity(viewer, entity);
    return entityView(entity);
  },

  /** Every host, venue and community one Duncit account stands behind. */
  async userNetwork(viewer: StrategicViewer, userId: string) {
    if (!isObjectIdOrHexString(userId)) throw badInput('That is not a Duncit user id.');
    await inSequence(STRATEGIC_TYPES, (type) => syncPartners(type));
    const entities = await StrategicEntityModel.find({ user_ids: userId, partner_id: { $ne: null } }).sort({ entity_type: 1, name: 1 }).limit(50).lean<StrategicEntityDoc[]>();
    return entities.filter((entity) => isInCity(viewer, entity)).map((entity) => entityView(entity));
  },
};
