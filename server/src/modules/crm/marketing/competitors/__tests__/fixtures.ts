import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { MarketingRunModel } from '../../runs/marketingRun.model';
import { SYSTEM_ACTOR, withRun, type RunContext } from '../../runs/marketingRun.service';
import { CompetitorBusinessModel, CompetitorItemModel, CompetitorModel, CompetitorSnapshotModel, CompetitorSourceModel, type CompetitorBusinessDoc, type CompetitorDoc, type CompetitorSourceDoc } from '../competitor.model';
import { CompetitorAnalysisModel, CompetitorCandidateModel, CompetitorScoreModel, CompetitorSearchModel, CompetitorSuggestionModel } from '../competitor.results.model';
import { COMPETITOR_SETTING_DEFAULTS, CompetitorSettingsModel, type CompetitorSettings } from '../competitor.settings';
import type { Subject } from '../competitor.sync';
import { metricsOf, type SourceMetrics, type SourceOwner } from '../competitor.types';
import { postItem } from '../readers/reader.posts';

/** Records of the Competitors section as they are stored, and the actors who work with them. */

type Over = Record<string, unknown>;

export const NOW = new Date('2026-12-01T06:00:00Z');
export const DAY = 86_400_000;
export const daysBefore = (days: number, from: Date = NOW): Date => new Date(from.getTime() - days * DAY);
export const gone = (): string => new Types.ObjectId().toHexString();

const MODELS = [CompetitorBusinessModel, CompetitorModel, CompetitorSourceModel, CompetitorSnapshotModel, CompetitorItemModel, CompetitorScoreModel, CompetitorAnalysisModel, CompetitorSuggestionModel, CompetitorCandidateModel, CompetitorSearchModel, CompetitorSettingsModel];

/** The unique indexes are there before a test rests on one. */
export const indexesReady = async (): Promise<void> => {
  await Promise.all(MODELS.map((model) => model.init()));
};

let made = 0;
const next = (): number => {
  made += 1;
  return made;
};

const leanBusiness = async (id: unknown) => (await CompetitorBusinessModel.findById(id).lean()) as CompetitorBusinessDoc;
const leanCompetitor = async (id: unknown) => (await CompetitorModel.findById(id).lean()) as CompetitorDoc;
const leanSource = async (id: unknown) => (await CompetitorSourceModel.findById(id).lean()) as CompetitorSourceDoc;

export async function business(over: Over = {}): Promise<CompetitorBusinessDoc> {
  return leanBusiness((await CompetitorBusinessModel.create({ name: `Business ${next()}`, ...over }))._id);
}

/** A competitor in these businesses. */
export async function competitor(businesses: readonly { _id: unknown }[], over: Over = {}): Promise<CompetitorDoc> {
  const business_ids = businesses.map(({ _id }) => String(_id));
  return leanCompetitor((await CompetitorModel.create({ name: `Competitor ${next()}`, business_ids, ...over }))._id);
}

export async function source(owner: SourceOwner, ownerId: unknown, over: Over = {}): Promise<CompetitorSourceDoc> {
  const handle = `handle${next()}`;
  const doc = await CompetitorSourceModel.create({ owner, owner_id: String(ownerId), kind: 'INSTAGRAM', handle, url: `https://www.instagram.com/${handle}/`, key: `INSTAGRAM:${handle}`, next_sync_at: daysBefore(1), ...over });
  return leanSource(doc._id);
}

/** A source that was read, with these figures. */
export const readSourceDoc = (owner: SourceOwner, ownerId: unknown, metrics: Partial<SourceMetrics>, over: Over = {}) => source(owner, ownerId, { status: 'OK', metrics: metricsOf(metrics), last_synced_at: NOW, ...over });

export const item = (owner: SourceOwner, ownerId: unknown, over: Over = {}) =>
  CompetitorItemModel.create({ ...postItem({ external_id: `p${next()}`, kind: 'POST' }), source_id: 's1', owner, owner_id: String(ownerId), source_kind: 'INSTAGRAM', first_seen_at: NOW, last_seen_at: NOW, purge_at: new Date(Date.now() + 90 * DAY), ...over });

export const snapshot = (sourceId: unknown, owner: SourceOwner, ownerId: unknown, day: string, followers: number | null) =>
  CompetitorSnapshotModel.create({ source_id: String(sourceId), owner, owner_id: String(ownerId), day, followers });

export const reload = { business: leanBusiness, competitor: leanCompetitor, source: leanSource };

export const subjectOf = (owner: SourceOwner, doc: { _id: unknown; name: string }, city = ''): Subject => ({ owner, id: String(doc._id), name: doc.name, city });

export const settingsWith = (over: Partial<CompetitorSettings> = {}): CompetitorSettings => ({ ...COMPETITOR_SETTING_DEFAULTS, ...over });

/** Work done as a recorded run, the way the jobs do it. */
export const inRun = <T>(body: (run: RunContext) => Promise<T>): Promise<T> => withRun({ workflow: 'COMPETITOR', name: 'test', trigger: 'SYSTEM', actor: SYSTEM_ACTOR }, body);

export interface RecordedRun {
  name: string;
  status: string;
  trigger: string;
  error: string;
  actor: { kind: string; id: string; name: string };
  steps: { key: string; label: string; status: string; tool: string; output_summary: string; error: string }[];
}

/** Every run on the log, the oldest first. */
export const recordedRuns = async (): Promise<RecordedRun[]> => (await MarketingRunModel.find().sort({ _id: 1 }).lean()) as unknown as RecordedRun[];

/** The AI's answer, as the client gives it back. */
export const answered = (value: unknown) => ({ ok: true, model: 'm', usage: {}, content: typeof value === 'string' ? value : JSON.stringify(value) });
export const refusedByAi = (message: string) => ({ ok: false, code: 'DISABLED', status: 0, message, model: 'm' });

/** Waits until this holds: what runs in the background has no other end to await. */
export async function until(check: () => Promise<boolean> | boolean, tries = 250): Promise<void> {
  if (await check()) return;
  if (tries === 0) throw new Error('It never happened.');
  await new Promise((resolve) => setTimeout(resolve, 15));
  await until(check, tries - 1);
}

export const USER = new Types.ObjectId().toHexString();
export const as = (...roles: string[]) => ({ user: { id: USER, email: 'asha@duncit.com', roles } }) as unknown as GraphQLContext;
export const nobody = { user: null } as unknown as GraphQLContext;

/** What refused a call: its code, its message and, for a form, its field errors. */
export async function refusal(work: Promise<unknown> | (() => unknown)): Promise<{ code: string; message: string; errors: string[] }> {
  try {
    await (typeof work === 'function' ? work() : work);
  } catch (error) {
    const { message, extensions } = error as { message: string; extensions?: { code?: string; errors?: string[] } };
    return { code: extensions?.code ?? '', message, errors: extensions?.errors ?? [] };
  }
  return { code: 'NOT_REFUSED', message: '', errors: [] };
}
