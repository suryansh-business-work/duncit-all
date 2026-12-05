import { GraphQLError } from 'graphql';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { defaultStages } from './leadStage.defaults';
import { LeadStageModel, type LeadStageDoc } from './leadStage.model';
import { stageKey, type CleanStage } from './leadStage.rules';

export interface PublicStage extends CleanStage {
  id: string;
  entity_type: CrmLeadEntityType;
  sort_order: number;
}

const DUPLICATE_KEY = 11000;
/** How long a lead type's stage names are trusted without a read; a miss always re-reads. */
const CACHE_MS = 30_000;
const cache = new Map<CrmLeadEntityType, { at: number; stages: PublicStage[] }>();

export const toPublicStage = (doc: LeadStageDoc): PublicStage => ({
  id: String(doc._id),
  entity_type: doc.entity_type as CrmLeadEntityType,
  name: doc.name,
  description: doc.description ?? '',
  exit_criteria: doc.exit_criteria ?? '',
  tone: doc.tone as PublicStage['tone'],
  phase: doc.phase as PublicStage['phase'],
  outcome: doc.outcome as PublicStage['outcome'],
  probability: doc.probability ?? 0,
  target_days: doc.target_days ?? null,
  sort_order: doc.sort_order,
});

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === DUPLICATE_KEY;

/** The first read of a type writes its built-in list; a second server doing the same at once loses quietly. */
async function seed(entityType: CrmLeadEntityType): Promise<void> {
  const docs = defaultStages(entityType).map((stage, index) => ({ ...stage, entity_type: entityType, name_key: stageKey(stage.name), sort_order: index }));
  try {
    await LeadStageModel.insertMany(docs, { ordered: true });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
  }
}

async function read(entityType: CrmLeadEntityType): Promise<PublicStage[]> {
  let docs = await LeadStageModel.find({ entity_type: entityType }).sort({ sort_order: 1 }).lean<LeadStageDoc[]>();
  if (!docs.length) {
    await seed(entityType);
    docs = await LeadStageModel.find({ entity_type: entityType }).sort({ sort_order: 1 }).lean<LeadStageDoc[]>();
  }
  const stages = docs.map(toPublicStage);
  cache.set(entityType, { at: Date.now(), stages });
  return stages;
}

const stageError = (message: string, code: string, extra: Record<string, unknown> = {}) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', reason: code, ...extra } });

export const leadStageService = {
  /** The type's stages in funnel order (fresh from the database). */
  list: read,

  /** The type's stages, from the short cache when it is warm. */
  async cached(entityType: CrmLeadEntityType): Promise<PublicStage[]> {
    const hit = cache.get(entityType);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.stages;
    return read(entityType);
  },

  forget(entityType: CrmLeadEntityType): void {
    cache.delete(entityType);
  },

  /** The stage names in order — what `crmLeadConfig` hands every lead form. */
  async names(entityType: CrmLeadEntityType): Promise<string[]> {
    return (await this.cached(entityType)).map((s) => s.name);
  },

  /** How many leads sit in each stored status, in one aggregate. */
  async leadCounts(entityType: CrmLeadEntityType): Promise<Map<string, number>> {
    const model = LEAD_MODELS[entityType] as unknown as {
      aggregate: (p: object[]) => Promise<{ _id: string | null; n: number }[]>;
    };
    const rows = await model.aggregate([{ $group: { _id: '$lead_status', n: { $sum: 1 } } }]);
    return new Map(rows.map((r) => [String(r._id ?? ''), r.n]));
  },

  /**
   * The status a create or update may store. A create without one starts in the
   * first open stage; any status given must be one of the type's stages (a cache
   * miss re-reads, so a stage added a moment ago on another server is accepted).
   */
  async resolveStatus(entityType: CrmLeadEntityType, status: unknown, mode: 'CREATE' | 'UPDATE'): Promise<string | undefined> {
    const given = typeof status === 'string' ? status.trim() : '';
    if (!given) {
      if (mode === 'UPDATE') return undefined;
      const stages = await this.cached(entityType);
      return (stages.find((s) => s.outcome === 'OPEN') ?? stages[0])?.name;
    }
    const find = (stages: PublicStage[]) => stages.find((s) => stageKey(s.name) === stageKey(given));
    const match = find(await this.cached(entityType)) ?? find(await read(entityType));
    if (!match) {
      const names = (await this.cached(entityType)).map((s) => s.name).join(', ');
      throw stageError(`"${given}" is not a stage of this lead type. Use one of: ${names}.`, 'UNKNOWN_STAGE', { field: 'lead_status' });
    }
    return match.name;
  },

  /** Sets `lead_status` on a create/update input to the stored stage name (or leaves an update without one alone). */
  async withStatus<T extends object>(entityType: CrmLeadEntityType, input: T, mode: 'CREATE' | 'UPDATE'): Promise<T> {
    const { lead_status: given, ...rest } = input as T & { lead_status?: unknown };
    const lead_status = await this.resolveStatus(entityType, given, mode);
    return (lead_status === undefined ? rest : { ...rest, lead_status }) as T;
  },

  /** Names of the type's Won stage(s) and Lost stage(s) — conversion analytics read these. */
  async outcomeNames(entityType: CrmLeadEntityType): Promise<{ won: string[]; lost: string[] }> {
    const stages = await this.cached(entityType);
    return {
      won: stages.filter((s) => s.outcome === 'WON').map((s) => s.name),
      lost: stages.filter((s) => s.outcome === 'LOST').map((s) => s.name),
    };
  },

  stageError,
};
