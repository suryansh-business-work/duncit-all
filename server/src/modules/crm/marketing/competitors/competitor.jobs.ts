import { addDays, addMinutes } from 'date-fns';
import { GraphQLError } from 'graphql';
import type { Model } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { SYSTEM_ACTOR, withRun, type RunActor, type RunContext } from '../runs/marketingRun.service';
import { analyseBusiness } from './competitor.analysis';
import { refreshContext } from './competitor.context';
import { startSearch } from './competitor.discovery';
import { indexBusiness, indexCompetitor } from './competitor.intel';
import { CompetitorBusinessModel, CompetitorModel, CompetitorSourceModel, type CompetitorBusinessDoc, type CompetitorDoc } from './competitor.model';
import { CompetitorSearchModel } from './competitor.results.model';
import { refreshScoresOf } from './competitor.scoring';
import { loadCompetitorSettings, type CompetitorSettings } from './competitor.settings';
import { syncSubject, type Subject, type SyncScope } from './competitor.sync';
import { isHeld } from './competitor.types';

/**
 * The work that runs by itself or at a press: reading a competitor, reading a
 * whole business, comparing it, and what the schedule does with each. One of
 * each at a time per subject, by a lease on its row: a crash lets go of it.
 */
const SYNC_LEASE_MIN = 30;
const ANALYSIS_LEASE_MIN = 20;
/** Subjects read in one pass of the schedule, so a pass ends well before the next. */
const SUBJECTS_PER_PASS = 6;

type LockField = 'sync_lock_until' | 'analysis_lock_until';

/** Take the lease, or answer false when somebody holds it. */
async function take(model: Model<never>, id: string, field: LockField, minutes: number): Promise<boolean> {
  const now = new Date();
  const taken = await (model as unknown as Model<Record<string, unknown>>).findOneAndUpdate(
    { _id: id, $or: [{ [field]: null }, { [field]: { $lt: now } }] },
    { $set: { [field]: addMinutes(now, minutes) } }
  );
  return taken !== null;
}

const letGo = (model: Model<never>, id: string, field: LockField) => (model as unknown as Model<Record<string, unknown>>).updateOne({ _id: id }, { $set: { [field]: null } });

const competitors = CompetitorModel as unknown as Model<never>;
const businesses = CompetitorBusinessModel as unknown as Model<never>;

const refuse = (message: string, code: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const competitorSubject = (doc: CompetitorDoc): Subject => ({ owner: 'COMPETITOR', id: String(doc._id), name: doc.name, city: doc.city ?? '' });
const ownSubject = (doc: CompetitorBusinessDoc): Subject => ({ owner: 'OWN', id: String(doc._id), name: doc.name, city: doc.cities?.[0] ?? '' });

/** Read one competitor, understand it, and tell Intel. Skipped when it is being read already. */
async function readCompetitor(run: RunContext, doc: CompetitorDoc, scope: SyncScope, settings: CompetitorSettings): Promise<boolean> {
  const id = String(doc._id);
  if (!(await take(competitors, id, 'sync_lock_until', SYNC_LEASE_MIN))) return false;
  try {
    await syncSubject(run, competitorSubject(doc), scope, settings, new Date());
    await run.step(`context-${id}`, `${doc.name}: write its context`, () => refreshContext(id, { patient: scope === 'DUE' }), { tool: 'marketing.competitor_context', summarize: String });
  } finally {
    await letGo(competitors, id, 'sync_lock_until');
  }
  return true;
}

async function readOwn(run: RunContext, doc: CompetitorBusinessDoc, scope: SyncScope, settings: CompetitorSettings): Promise<boolean> {
  const id = String(doc._id);
  if (!(await take(businesses, id, 'sync_lock_until', SYNC_LEASE_MIN))) return false;
  try {
    await syncSubject(run, ownSubject(doc), scope, settings, new Date());
  } finally {
    await letGo(businesses, id, 'sync_lock_until');
  }
  return true;
}

/** After a read: the scores of every business it touches, then Intel. */
async function settle(run: RunContext, businessIds: readonly string[], competitorIds: readonly string[]): Promise<void> {
  const ids = [...new Set(businessIds)];
  await run.step('score', 'Work out the scores', () => refreshScoresOf(ids), { summarize: () => `${ids.length} businesses` });
  await inSequence(competitorIds, indexCompetitor);
  await inSequence(ids, indexBusiness);
}

/** Work a person started: it goes on after the answer, and what fails is on its run. */
export function inBackground(work: Promise<unknown>, operation: string): void {
  work.catch((error: unknown) => logs.server.error('competitors', operation, { error, msg: `${operation} failed` }));
}

/** Work that was checked and is under way: a refusal is thrown before this, a failure is on its run. */
export interface Started<T> {
  finished: Promise<T>;
}

export async function startCompetitorSync(id: string, actor: RunActor): Promise<Started<void>> {
  const doc = await CompetitorModel.findById(id).lean<CompetitorDoc>();
  if (!doc || doc.status === 'ARCHIVED') return refuse('This competitor is no longer tracked.', 'NOT_FOUND');
  if (isHeld(doc.sync_lock_until)) refuse('This competitor is being read already.', 'CONFLICT');
  const settings = await loadCompetitorSettings();
  const finished = withRun({ workflow: 'COMPETITOR', name: `Read ${doc.name}`, trigger: 'USER', actor }, async (run) => {
    await readCompetitor(run, doc, 'ALL', settings);
    await settle(run, doc.business_ids ?? [], [id]);
  });
  return { finished };
}

/** Everyone in a business: our own accounts first, then each competitor. */
export async function startBusinessSync(id: string, actor: RunActor): Promise<Started<void>> {
  const business = await CompetitorBusinessModel.findById(id).lean<CompetitorBusinessDoc>();
  if (!business) return refuse('This business is no longer here.', 'NOT_FOUND');
  if (isHeld(business.sync_lock_until)) refuse('This business is being read already.', 'CONFLICT');
  const settings = await loadCompetitorSettings();
  const finished = withRun({ workflow: 'COMPETITOR', name: `Read everyone in ${business.name}`, trigger: 'USER', actor }, async (run) => {
    const docs = await CompetitorModel.find({ business_ids: id, status: 'ACTIVE' }).sort({ name: 1 }).lean<CompetitorDoc[]>();
    await readOwn(run, business, 'ALL', settings);
    await inSequence(docs, async (doc) => ((await run.cancelled()) ? false : readCompetitor(run, doc, 'ALL', settings)));
    await settle(run, [id], docs.map(({ _id }) => String(_id)));
  });
  return { finished };
}

async function keepFailure(businessId: string, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  await CompetitorBusinessModel.updateOne({ _id: businessId }, { $set: { analysis_error: message.slice(0, 300) } });
}

/** A comparison that failed is tried again the next day rather than after the settings' days. */
const RETRY_DAYS = 1;

/** One comparison, and when the next is due. */
async function compare(business: CompetitorBusinessDoc, actor: RunActor, trigger: 'USER' | 'SCHEDULE', settings: CompetitorSettings): Promise<string> {
  const id = String(business._id);
  const now = new Date();
  let nextInDays = RETRY_DAYS;
  try {
    const analysisId = await withRun({ workflow: 'COMPETITOR', name: `Competitors vs Duncit: ${business.name}`, trigger, actor }, (run) => analyseBusiness(run, id, settings, actor.id ?? ''));
    const error = analysisId ? '' : 'No competitor of this business has been read yet, so there was nothing to compare with.';
    await CompetitorBusinessModel.updateOne({ _id: id }, { $set: { analysis_error: error, ...(analysisId ? { last_analysis_at: now } : {}) } });
    if (analysisId) nextInDays = settings.analysis_every_days;
    await indexBusiness(id);
    return analysisId;
  } catch (error) {
    await keepFailure(id, error);
    throw error;
  } finally {
    await CompetitorBusinessModel.updateOne({ _id: id }, { $set: { next_analysis_at: addDays(now, nextInDays) } });
  }
}

/** Checked and leased before it is started, so a second press is told rather than ignored. */
export async function startAnalysis(businessId: string, actor: RunActor, trigger: 'USER' | 'SCHEDULE' = 'USER'): Promise<Started<string>> {
  const business = await CompetitorBusinessModel.findById(businessId).lean<CompetitorBusinessDoc>();
  if (!business) return refuse('This business is no longer here.', 'NOT_FOUND');
  if (!(await take(businesses, businessId, 'analysis_lock_until', ANALYSIS_LEASE_MIN))) refuse('This business is being compared already.', 'CONFLICT');
  const settings = await loadCompetitorSettings();
  return { finished: compare(business, actor, trigger, settings).finally(() => letGo(businesses, businessId, 'analysis_lock_until')) };
}

/**
 * Subjects with a source whose time has come, the longest waiting first. Only
 * active ones: a paused competitor's sources stay due for as long as it is paused,
 * and would fill every pass.
 */
async function dueSubjects(settings: CompetitorSettings, now: Date): Promise<{ owner: 'OWN' | 'COMPETITOR'; owner_id: string }[]> {
  const [active, open] = await Promise.all([CompetitorModel.find({ status: 'ACTIVE' }).select('_id').lean(), CompetitorBusinessModel.find({ is_active: true }).select('_id').lean()]);
  const idsOf = (docs: readonly { _id: unknown }[]) => docs.map(({ _id }) => String(_id));
  const rows = await CompetitorSourceModel.aggregate<{ _id: { owner: 'OWN' | 'COMPETITOR'; owner_id: string } }>([
    {
      $match: {
        is_active: true,
        removed_at: null,
        next_sync_at: { $lte: now },
        ...(settings.read_whatsapp ? {} : { kind: { $ne: 'WHATSAPP_GROUP' } }),
        $or: [
          { owner: 'COMPETITOR', owner_id: { $in: idsOf(active) } },
          { owner: 'OWN', owner_id: { $in: idsOf(open) } },
        ],
      },
    },
    { $group: { _id: { owner: '$owner', owner_id: '$owner_id' }, since: { $min: '$next_sync_at' } } },
    { $sort: { since: 1 } },
    { $limit: SUBJECTS_PER_PASS },
  ]);
  return rows.map(({ _id }) => _id);
}

interface Due {
  competitors: CompetitorDoc[];
  businesses: CompetitorBusinessDoc[];
}

async function dueNow(settings: CompetitorSettings, now: Date): Promise<Due> {
  const subjects = await dueSubjects(settings, now);
  const idsOf = (owner: 'OWN' | 'COMPETITOR') => subjects.filter((subject) => subject.owner === owner).map(({ owner_id }) => owner_id);
  const [competitorDocs, businessDocs] = await Promise.all([
    CompetitorModel.find({ _id: { $in: idsOf('COMPETITOR') } }).lean<CompetitorDoc[]>(),
    CompetitorBusinessModel.find({ _id: { $in: idsOf('OWN') } }).lean<CompetitorBusinessDoc[]>(),
  ]);
  return { competitors: competitorDocs, businesses: businessDocs };
}

/** Read what is due. A pass with nothing due leaves no trace on the run log. */
export async function syncPass(settings: CompetitorSettings, now: Date): Promise<number> {
  const due = await dueNow(settings, now);
  const total = due.competitors.length + due.businesses.length;
  if (total === 0) return 0;
  await withRun({ workflow: 'COMPETITOR', name: `Read competitors: ${total} due`, trigger: 'SCHEDULE', actor: SYSTEM_ACTOR }, async (run) => {
    await inSequence(due.businesses, (doc) => readOwn(run, doc, 'DUE', settings));
    await inSequence(due.competitors, (doc) => readCompetitor(run, doc, 'DUE', settings));
    await settle(
      run,
      [...due.businesses.map(({ _id }) => String(_id)), ...due.competitors.flatMap((doc) => doc.business_ids ?? [])],
      due.competitors.map(({ _id }) => String(_id))
    );
  });
  return total;
}

const dueBusiness = (field: 'next_analysis_at' | 'next_discovery_at', now: Date, free: Record<string, unknown> = {}) =>
  CompetitorBusinessModel.findOne({ is_active: true, ...free, $or: [{ [field]: null }, { [field]: { $lte: now } }] }).sort({ [field]: 1, _id: 1 }).lean<CompetitorBusinessDoc>();

/** At most one comparison a pass, and only where somebody has been read. */
export async function analysisPass(now: Date): Promise<boolean> {
  // One that is being compared already (a person pressed Compare now) does not hold up the others.
  const business = await dueBusiness('next_analysis_at', now, { $nor: [{ analysis_lock_until: { $gt: new Date() } }] });
  if (!business) return false;
  const id = String(business._id);
  const readable = await CompetitorModel.exists({ business_ids: id, status: 'ACTIVE', last_synced_at: { $ne: null } });
  if (!readable) {
    // Looked at again tomorrow rather than at every pass.
    await CompetitorBusinessModel.updateOne({ _id: id }, { $set: { next_analysis_at: addDays(now, 1) } });
    return false;
  }
  const { finished } = await startAnalysis(id, SYSTEM_ACTOR, 'SCHEDULE');
  await finished;
  return true;
}

/** At most one search of the internet a pass; it is due again after the settings' days, or tomorrow when it failed. */
export async function discoveryPass(settings: CompetitorSettings, now: Date): Promise<boolean> {
  const business = await dueBusiness('next_discovery_at', now);
  if (!business) return false;
  // Refused (a person's search is running): it stays due and the next pass asks again.
  const { id, finished } = await startSearch(String(business._id), '', SYSTEM_ACTOR, 'SCHEDULE');
  await finished;
  const search = await CompetitorSearchModel.findById(id).select('status').lean();
  const days = search?.status === 'DONE' ? settings.discovery_every_days : RETRY_DAYS;
  await CompetitorBusinessModel.updateOne({ _id: business._id }, { $set: { next_discovery_at: addDays(now, days) } });
  return true;
}
