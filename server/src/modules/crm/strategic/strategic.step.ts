import { logs } from '@observability/log';
import { BackgroundJobModel, type LeanBackgroundJob } from '@modules/platform/backgroundJob/backgroundJob.model';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { serperReady } from '@modules/crm/marketing/igLeads/igLead.serper';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { planQueries } from '@modules/crm/leadResearch/leadResearch.ai';
import { leadResearchService } from '@modules/crm/leadResearch/leadResearch.service';
import { inSequence } from '@utils/in-sequence';
import { JOB_PHASES, LEAD_TYPE_OF, STRATEGIC_CRM_FLAG, STRATEGIC_LIMITS, type JobPhase, type StrategicType } from './strategic.constants';
import type { StrategicConfig } from './strategic.config';
import { enrichLead, syncCandidate } from './strategic.crm';
import { runSearch, type SearchTask, type StatChange } from './strategic.discover';
import { entitiesByIds, entityById, pairOf, pointOf, refreshConnectionCounts } from './strategic.entities';
import { recordFacts } from './strategic.evidence';
import { connectKnown, knownAround } from './strategic.internal';
import { resolveLocation } from './strategic.location';
import { StrategicEntityModel, StrategicJobModel, StrategicRelationModel, type StrategicEntityDoc, type StrategicJobDoc, type StrategicRelationDoc } from './strategic.model';
import { categoryNames } from './strategic.partners';
import { crmStatusOf, identityOf, loadProfile, loadProfiles } from './strategic.profile';
import { cachedWeb, readPages, webPages, type PageText } from './strategic.reader';
import { routesFrom, type TravelLeg, type TravelMode } from './strategic.routes';
import { meetsConfig, scorePair, scoringRules } from './strategic.score';

/**
 * One step of a STRATEGIC_RESEARCH background job. The research document holds
 * the phase, the cursor and the queue, so a restart (or a retry days later)
 * carries on where the last finished step left it. Every write a step makes is
 * an upsert or a "still blank" update: running one twice changes nothing.
 */

const LOG = 'strategic';
const NOTES_KEPT = 40;
const ENRICH_AGAIN_MS = 30 * 24 * 60 * 60 * 1000;
const ROUTE_AGAIN_MS = 30 * 24 * 60 * 60 * 1000;

interface StepPlan {
  /** Where the job goes next; the same phase while it has more to do. */
  phase: JobPhase;
  cursor: number;
  queue?: string[];
  tasks?: Array<SearchTask & { attempts: number }>;
  stats?: StatChange;
  notes?: Array<{ source: string; message: string }>;
}

const configOf = (job: StrategicJobDoc) => job.config as StrategicConfig;
const jobIdOf = (job: StrategicJobDoc) => String(job._id);
const actorOfJob = (job: StrategicJobDoc): QualityActor => ({ id: job.requested_by?.id ?? null, name: job.requested_by?.name ?? '' });
const note = (source: string, message: string) => ({ source, message: message.slice(0, 300) });

/** The entities this job has connected to its anchor, nearest first; a target with no known place comes last. */
async function targetIds(job: StrategicJobDoc): Promise<string[]> {
  const only = configOf(job).only_entity_id;
  if (only) return [only];
  const rows = await StrategicRelationModel.find({ job_ids: jobIdOf(job) }).select('a_id b_id distance_km').lean<Array<Pick<StrategicRelationDoc, 'a_id' | 'b_id' | 'distance_km'>>>();
  const far = (row: { distance_km?: number | null }) => row.distance_km ?? Number.MAX_SAFE_INTEGER;
  return [...rows].sort((x, y) => far(x) - far(y)).map((row) => (row.a_id === job.anchor_id ? row.b_id : row.a_id));
}

async function locate(job: StrategicJobDoc): Promise<StepPlan> {
  const anchor = await entityById(job.anchor_id);
  const { located, notes } = await resolveLocation(anchor, { detail: `strategic ${jobIdOf(job)}` });
  if (!located) {
    throw new Error(`No address, listing, event venue or area could be confirmed for ${anchor.name}. Add its address or area in its partner or CRM record, then retry.`);
  }
  const rows = notes.map((message) => note('LOCATION', message));
  return { phase: configOf(job).only_entity_id ? 'ENRICH' : 'INTERNAL', cursor: 0, notes: rows };
}

async function internal(job: StrategicJobDoc): Promise<StepPlan> {
  const config = configOf(job);
  const type = config.targets[job.cursor];
  if (!type) return { phase: 'PLAN', cursor: 0 };
  const stats = await connectKnown(type, await entityById(job.anchor_id), config, jobIdOf(job));
  return { phase: 'INTERNAL', cursor: job.cursor + 1, stats };
}

/** Where each kind is looked for: the first source takes every search, the second only the first one. */
const SOURCES: Readonly<Record<StrategicType, readonly [SearchTask['source'], SearchTask['source']]>> = {
  VENUE: ['GOOGLE_MAPS', 'INSTAGRAM'],
  HOST: ['INSTAGRAM', 'GOOGLE_MAPS'],
  COMMUNITY: ['INSTAGRAM', 'GOOGLE_MAPS'],
};

/** The words that say what the anchor does: the categories asked for, else its own. */
async function categoryWords(config: StrategicConfig, anchor: StrategicEntityDoc): Promise<string> {
  const asked = [...(await categoryNames(config.category_ids)).values()];
  return (asked.length > 0 ? asked : [anchor.category, ...anchor.topics]).filter(Boolean).slice(0, 3).join(', ');
}

export function tasksFor(type: StrategicType, queries: readonly string[], place: string, limit: number): Array<SearchTask & { attempts: number }> {
  const [main, second] = SOURCES[type];
  const placed = queries.map((query) => (query.toLowerCase().includes(place.toLowerCase()) ? query : `${query} ${place}`.trim()));
  const tasks = [...placed.slice(0, 1).map((query) => ({ query, source: second })), ...placed.map((query) => ({ query, source: main }))];
  return tasks.slice(0, limit).map((task) => ({ ...task, target: type, attempts: 0 }));
}

/** What a search for each type is told to look for when the AI did not plan it. */
const TYPE_WORD: Record<StrategicType, string> = { HOST: 'classes and workshops', VENUE: 'event venue', COMMUNITY: 'community club' };

async function plan(job: StrategicJobDoc): Promise<StepPlan> {
  const config = configOf(job);
  if (!config.include_new) return { phase: 'SYNC', cursor: 0, queue: [] };
  if (!(await serperReady())) return { phase: 'SYNC', cursor: 0, queue: [], notes: [note('SEARCH', 'Public search needs the Serper API key (Tech › Environment › SERPER), so only known partners and CRM leads are shown.')] };
  const anchor = await entityById(job.anchor_id);
  const category = await categoryWords(config, anchor);
  const perType = Math.floor(STRATEGIC_LIMITS.searchesPerJob / config.targets.length);
  const tasks: StepPlan['tasks'] = [];
  const notes: StepPlan['notes'] = [];
  await inSequence(config.targets, async (type) => {
    const planned = await planQueries({ lead_type: LEAD_TYPE_OF[type], city: anchor.city, locality: anchor.area, category, keywords: config.keywords }, `strategic ${jobIdOf(job)}`);
    // Without the AI every type would search the same words, and the first to run would claim what all of them find.
    const queries = planned.planned_by === 'AI' ? planned.queries : planned.queries.map((query) => `${query} ${TYPE_WORD[type]}`);
    tasks.push(...tasksFor(type, queries, anchor.city, perType));
    if (planned.note) notes.push(note('PLAN', planned.note));
  });
  return { phase: 'DISCOVER', cursor: 0, queue: [], tasks, notes };
}

async function discover(job: StrategicJobDoc): Promise<StepPlan> {
  const task = job.tasks[job.cursor];
  if (!task) return { phase: 'SYNC', cursor: 0 };
  const next = { phase: 'DISCOVER' as const, cursor: job.cursor + 1 };
  const config = configOf(job);
  const anchor = await entityById(job.anchor_id);
  const search: SearchTask = { target: task.target, source: task.source, query: task.query };
  try {
    const known = await knownAround(task.target, anchor, config);
    const outcome = await runSearch(search, { anchor, config, jobId: jobIdOf(job), actor: actorOfJob(job), known, category: await categoryWords(config, anchor) });
    return { ...next, stats: outcome.stats, queue: [...new Set([...job.queue, ...outcome.candidates])], notes: outcome.notes.map((message) => note(task.source, message)) };
  } catch (error) {
    // A source that refuses fails this search, not the research: it goes to the back of the line once.
    const attempts = task.attempts + 1;
    const again = attempts < STRATEGIC_LIMITS.taskAttempts;
    const tasks = again ? [...job.tasks.map((row) => ({ target: row.target, source: row.source, query: row.query, attempts: row.attempts })), { ...search, attempts }] : undefined;
    return { ...next, tasks, notes: [note(task.source, `"${task.query}": ${(error as Error).message}${again ? ' (will be tried once more)' : ''}`)] };
  }
}

async function sync(job: StrategicJobDoc): Promise<StepPlan> {
  const id = job.queue[job.cursor];
  if (!id) return { phase: 'ENRICH', cursor: 0 };
  if (!(await isFeatureEnabled(STRATEGIC_CRM_FLAG))) {
    return { phase: 'ENRICH', cursor: 0, stats: { pending: job.queue.length - job.cursor }, notes: [note('CRM', 'Adding to the CRM is switched off (Tech › Feature Flags), so new leads stay pending.')] };
  }
  const next = { phase: 'SYNC' as const, cursor: job.cursor + 1 };
  const [entity] = await entitiesByIds([id]);
  if (!entity) return next;
  const answer = await syncCandidate(entity, actorOfJob(job), jobIdOf(job));
  if (answer.outcome === 'PENDING') return { ...next, stats: { pending: 1 } };
  return { ...next, stats: answer.outcome === 'CREATED' ? { crm_created: 1 } : { duplicates: 1 } };
}

/** The nearest targets nobody has read about lately. */
async function enrichQueue(job: StrategicJobDoc): Promise<string[]> {
  const ids = await targetIds(job);
  if (configOf(job).only_entity_id) return ids;
  const stale = await StrategicEntityModel.find({ _id: { $in: ids }, $or: [{ enriched_at: null }, { enriched_at: { $lt: new Date(Date.now() - ENRICH_AGAIN_MS) } }] }).select('_id').lean();
  const wanted = new Set(stale.map((row) => String(row._id)));
  return ids.filter((id) => wanted.has(id)).slice(0, STRATEGIC_LIMITS.enrichPerJob);
}

async function pagesAbout(entity: StrategicEntityDoc, handle: string): Promise<PageText[]> {
  const pages = (await serperReady()) ? webPages(await cachedWeb(`"${entity.name}" ${entity.city} workshop event tickets booking`.replaceAll(/\s+/g, ' '))) : [];
  const instagram = handle ? await (await discoveryReader())?.read(handle) : null;
  return instagram ? [...pages, { kind: 'INSTAGRAM', url: `https://www.instagram.com/${instagram.username}/`, title: `${entity.name} ${instagram.name}`, text: instagram.bio }] : pages;
}

async function enrichOne(entity: StrategicEntityDoc, job: StrategicJobDoc): Promise<Pick<StepPlan, 'stats' | 'notes'>> {
  const id = String(entity._id);
  const before = await loadProfile(entity);
  const read = await readPages({ name: entity.name, type: before.type, city: entity.city }, await pagesAbout(entity, identityOf(before).instagram), `strategic ${jobIdOf(job)}`);
  await recordFacts(id, jobIdOf(job), read);
  const notes = read.note ? [note('AI', read.note)] : [];
  if (!entity.lead_id || !(await isFeatureEnabled(STRATEGIC_CRM_FLAG))) return { notes };
  const candidate = entity.candidate_id ? await leadResearchService.candidate(entity.candidate_id) : null;
  const filled = await enrichLead(await loadProfile(await entityById(id)), candidate, actorOfJob(job));
  return { notes, stats: filled.length > 0 ? { crm_enriched: 1 } : {} };
}

async function enrich(job: StrategicJobDoc): Promise<StepPlan> {
  const queue = job.cursor === 0 ? await enrichQueue(job) : job.queue;
  const id = queue[job.cursor];
  if (!id) return { phase: 'ROUTE', cursor: 0, queue: [] };
  const next = { phase: 'ENRICH' as const, cursor: job.cursor + 1, queue };
  const [entity] = await entitiesByIds([id]);
  if (!entity) return next;
  try {
    return { ...next, ...(await enrichOne(entity, job)) };
  } catch (error) {
    return { ...next, notes: [note('ENRICH', `${entity.name}: ${(error as Error).message}`)] };
  }
}

type RouteField = 'walking' | 'driving';

/** Ask Google for one travel mode to the targets that have no recent answer. */
async function routeMode(anchor: StrategicEntityDoc, rows: ReadonlyArray<{ relation: StrategicRelationDoc; target: StrategicEntityDoc }>, mode: TravelMode): Promise<string> {
  const field: RouteField = mode === 'WALK' ? 'walking' : 'driving';
  const since = Date.now() - ROUTE_AGAIN_MS;
  const origin = pointOf(anchor);
  const due = rows.flatMap(({ relation, target }) => {
    const point = pointOf(target);
    const recent = (relation[field]?.at.getTime() ?? 0) > since;
    const tooFar = mode === 'WALK' && (relation.distance_km ?? 0) > STRATEGIC_LIMITS.walkingMaxKm;
    return point && !recent && !tooFar ? [{ id: relation._id, point }] : [];
  });
  if (!origin || due.length === 0) return '';
  const answer = await routesFrom(origin, due.map((row) => row.point), mode);
  if (!answer.ok) return answer.reason;
  const at = new Date();
  const writes = answer.legs.flatMap((leg: TravelLeg | null, index) => (leg ? [{ updateOne: { filter: { _id: due[index].id }, update: { $set: { [field]: { ...leg, at } } } } }] : []));
  if (writes.length > 0) await StrategicRelationModel.bulkWrite(writes as never);
  return '';
}

/** One anchor's connections to these entities, each with its target. */
async function connectionsOf(anchorId: string, ids: readonly string[]): Promise<Array<{ relation: StrategicRelationDoc; target: StrategicEntityDoc }>> {
  const [relations, targets] = await Promise.all([
    StrategicRelationModel.find({ pair_key: { $in: ids.map((id) => pairOf(anchorId, id).pair_key) } }).lean<StrategicRelationDoc[]>(),
    entitiesByIds(ids),
  ]);
  const byId = new Map(targets.map((target) => [String(target._id), target]));
  return relations.flatMap((relation) => {
    const target = byId.get(relation.a_id === anchorId ? relation.b_id : relation.a_id);
    return target ? [{ relation, target }] : [];
  });
}

/** Routes for a set of targets, in both modes; the reasons of any that could not be asked. */
export async function addRoutes(anchor: StrategicEntityDoc, ids: readonly string[]): Promise<string[]> {
  const rows = await connectionsOf(String(anchor._id), ids);
  const reasons = [await routeMode(anchor, rows, 'DRIVE'), await routeMode(anchor, rows, 'WALK')];
  return [...new Set(reasons.filter(Boolean))];
}

async function route(job: StrategicJobDoc): Promise<StepPlan> {
  const queue = job.cursor === 0 ? await targetIds(job) : job.queue;
  const batch = queue.slice(job.cursor, job.cursor + STRATEGIC_LIMITS.routesPerCall);
  if (batch.length === 0) return { phase: 'SCORE', cursor: 0, queue: [] };
  const reasons = await addRoutes(await entityById(job.anchor_id), batch);
  // A key or quota problem answers every batch the same way; one note says it.
  if (reasons.length > 0) return { phase: 'SCORE', cursor: 0, queue: [], notes: reasons.map((reason) => note('ROUTES', reason)) };
  return { phase: 'ROUTE', cursor: job.cursor + batch.length, queue };
}

/** The kinds of record the research was asked to show. */
function included(entity: StrategicEntityDoc, config: StrategicConfig, jobId: string): boolean {
  const status = crmStatusOf(entity, jobId);
  if (status === 'ONBOARDED') return config.include_onboarded;
  return status === 'EXISTING' ? config.include_crm : config.include_new;
}

async function score(job: StrategicJobDoc): Promise<StepPlan> {
  const config = configOf(job);
  const queue = job.cursor === 0 ? await targetIds(job) : job.queue;
  const batch = queue.slice(job.cursor, job.cursor + STRATEGIC_LIMITS.routesPerCall);
  if (batch.length === 0) return { phase: 'DONE', cursor: 0, queue };
  const jobId = jobIdOf(job);
  const anchor = await loadProfile(await entityById(job.anchor_id));
  const rows = await connectionsOf(job.anchor_id, batch);
  const [targets, rules] = await Promise.all([loadProfiles(rows.map((row) => row.target)), scoringRules()]);
  const kept = await inSequence(rows, async ({ relation }, index) => {
    const target = targets[index];
    const { forward } = await scorePair(anchor, target, relation, rules);
    const keep = Boolean(config.only_entity_id) || (included(target.entity, config, jobId) && meetsConfig(target, forward.score, config));
    // The connection is true either way; it just is not a result of this research.
    if (!keep) await StrategicRelationModel.updateOne({ _id: relation._id }, { $pull: { job_ids: jobId } });
    return keep;
  });
  return { phase: 'SCORE', cursor: job.cursor + batch.length, queue, stats: { connections: kept.filter(Boolean).length } };
}

async function wrapUp(job: StrategicJobDoc): Promise<void> {
  await refreshConnectionCounts([job.anchor_id, ...job.queue]);
}

const HANDLERS: Readonly<Record<Exclude<JobPhase, 'DONE'>, (job: StrategicJobDoc) => Promise<StepPlan>>> = { LOCATE: locate, INTERNAL: internal, PLAN: plan, DISCOVER: discover, SYNC: sync, ENRICH: enrich, ROUTE: route, SCORE: score };

async function save(job: StrategicJobDoc, next: StepPlan): Promise<void> {
  const at = new Date();
  const inc = Object.fromEntries(Object.entries(next.stats ?? {}).map(([key, value]) => [`stats.${key}`, value]));
  await StrategicJobModel.updateOne(
    { _id: job._id, status: 'RUNNING' },
    {
      $set: { phase: next.phase, cursor: next.cursor, ...(next.queue ? { queue: next.queue } : {}), ...(next.tasks ? { tasks: next.tasks } : {}) },
      ...(Object.keys(inc).length > 0 ? { $inc: inc } : {}),
      ...(next.notes?.length ? { $push: { notes: { $each: next.notes.map((row) => ({ ...row, at })), $slice: -NOTES_KEPT } } } : {}),
    }
  );
}

/** How far through a research is, 0 to 100: each phase is worth an equal share, and its queue fills it. */
export function progressOf(job: Pick<StrategicJobDoc, 'phase' | 'cursor' | 'queue' | 'tasks' | 'config' | 'status'>): number {
  if (job.status === 'COMPLETED') return 100;
  const steps = JOB_PHASES.length - 1;
  const size: Partial<Record<JobPhase, number>> = { INTERNAL: (job.config as StrategicConfig).targets.length, DISCOVER: job.tasks.length, SYNC: job.queue.length, ENRICH: job.queue.length, ROUTE: job.queue.length, SCORE: job.queue.length };
  const part = Math.min(1, job.cursor / Math.max(size[job.phase as JobPhase] ?? 0, 1));
  return Math.min(99, Math.round(((JOB_PHASES.indexOf(job.phase as JobPhase) + part) / steps) * 100));
}

/** Close a research and say so on its anchor. */
export async function finishResearch(job: Pick<StrategicJobDoc, '_id' | 'anchor_id' | 'config'>, status: 'COMPLETED' | 'FAILED' | 'CANCELLED', message = ''): Promise<boolean> {
  const now = new Date();
  const closed = await StrategicJobModel.updateOne({ _id: job._id, status: 'RUNNING' }, { $set: { status, error_message: message, finished_at: now } });
  if (closed.modifiedCount === 0) return false;
  const researched = status === 'COMPLETED' ? { last_researched_at: now } : {};
  await StrategicEntityModel.updateOne({ _id: job.anchor_id }, { $set: { research_status: status, last_job_id: String(job._id), ...researched } });
  return true;
}

/** Run the next piece of a research. False when it has finished, or was cancelled meanwhile. */
export async function strategicResearchStep(background: LeanBackgroundJob): Promise<boolean> {
  const job = await StrategicJobModel.findOne({ _id: String(background.params.job_id), status: 'RUNNING' }).lean<StrategicJobDoc>();
  if (!job) return false;
  const phase = job.phase as JobPhase;
  try {
    if (phase === 'DONE') {
      await wrapUp(job);
      await finishResearch(job, 'COMPLETED');
      await BackgroundJobModel.updateOne({ _id: background._id }, { $set: { succeeded: background.total } });
      return false;
    }
    const next = await HANDLERS[phase](job);
    await save(job, next);
    await BackgroundJobModel.updateOne({ _id: background._id }, { $set: { succeeded: progressOf({ ...job, ...next, tasks: (next.tasks ?? job.tasks) as StrategicJobDoc['tasks'], queue: next.queue ?? job.queue }) } });
    return true;
  } catch (error) {
    logs.server.error(LOG, 'step', { error, job_id: jobIdOf(job), phase });
    await finishResearch(job, 'FAILED', (error as Error).message.slice(0, 500));
    throw error;
  }
}
