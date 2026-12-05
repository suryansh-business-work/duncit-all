import { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { inSequence } from '@utils/in-sequence';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { LeadStageModel } from './leadStage.model';
import { cleanStage, stageKey, validateStages, type CleanStage, type StageDraft } from './leadStage.rules';
import { leadStageService, type PublicStage } from './leadStage.service';

/** Leads one save may move between stages; more needs moving in smaller steps from the lead lists. */
export const MAX_LEADS_MOVED = 20_000;

export interface SaveStagesInput {
  entity_type: CrmLeadEntityType;
  stages: StageDraft[];
  /** Where the leads of a removed stage go: `from` a removed stage's name, `to` a stage in the new list. */
  reassign?: { from: string; to: string }[] | null;
}

interface LeadMove { from: string; to: string }

type LeadModel = {
  find: (q: object) => { select: (f: string) => { lean: () => Promise<{ _id: Types.ObjectId }[]> } };
  updateOne: (q: object, u: object) => Promise<unknown>;
};
const leadModel = (entityType: CrmLeadEntityType) => LEAD_MODELS[entityType] as unknown as LeadModel;

function assertValid(stages: StageDraft[]): CleanStage[] {
  const issues = validateStages(stages);
  if (issues.length) {
    throw leadStageService.stageError(issues.map((i) => i.message).join(' '), 'INVALID_STAGES', { issues });
  }
  return stages.map(cleanStage);
}

/** Kept stages whose name changed carry their leads to the new name. */
function renameMoves(current: PublicStage[], next: CleanStage[]): LeadMove[] {
  const byId = new Map(current.map((s) => [s.id, s]));
  const moves: LeadMove[] = [];
  for (const stage of next) {
    if (!stage.id) continue;
    const before = byId.get(stage.id);
    if (!before) throw leadStageService.stageError(`Stage ${stage.id} is not one of this lead type’s stages; reload and try again.`, 'UNKNOWN_STAGE_ID');
    if (before.name !== stage.name) moves.push({ from: before.name, to: stage.name });
  }
  return moves;
}

/**
 * Where a removed stage's leads go: a new stage with the same name, else the
 * `reassign` target. `undefined` means nobody said, so the save is refused.
 */
function removedTarget(removed: PublicStage, nextKeys: Map<string, string>, reassign: LeadMove[]): string | undefined {
  const sameName = nextKeys.get(stageKey(removed.name));
  if (sameName) return sameName;
  const target = reassign.find((r) => stageKey(r.from) === stageKey(removed.name));
  return target ? nextKeys.get(stageKey(target.to)) : undefined;
}

/** Renamed stages carry their leads to the new name; removed stages with leads need a `reassign` target. */
function planMoves(current: PublicStage[], next: CleanStage[], counts: Map<string, number>, reassign: LeadMove[]): LeadMove[] {
  const nextKeys = new Map(next.map((s) => [stageKey(s.name), s.name]));
  const moves = renameMoves(current, next);
  const kept = new Set(next.map((s) => s.id).filter(Boolean));
  const missing: string[] = [];
  for (const removed of current.filter((s) => !kept.has(s.id))) {
    const count = counts.get(removed.name) ?? 0;
    if (!count) continue;
    const to = removedTarget(removed, nextKeys, reassign);
    if (to) moves.push({ from: removed.name, to });
    else missing.push(`${removed.name} (${count})`);
  }
  if (missing.length) {
    throw leadStageService.stageError(
      `These stages still have leads; pick the stage their leads move to: ${missing.join(', ')}.`,
      'STAGE_HAS_LEADS',
      { stages: missing },
    );
  }
  return moves.filter((m) => m.from !== m.to);
}

/** Two stages may swap names in one save, so names are parked on a unique placeholder first. */
async function writeStages(entityType: CrmLeadEntityType, current: PublicStage[], next: CleanStage[], session?: ClientSession) {
  const kept = new Set(next.map((s) => s.id).filter((id): id is string => Boolean(id)));
  const removedIds = current.filter((s) => !kept.has(s.id)).map((s) => new Types.ObjectId(s.id));
  if (removedIds.length) await LeadStageModel.deleteMany({ _id: { $in: removedIds } }, { session });
  // One write at a time: they share the transaction's session, and the parking must land before the renames.
  await inSequence([...kept], async (id) => {
    await LeadStageModel.updateOne({ _id: id }, { $set: { name_key: `~${id}` } }, { session });
  });
  await inSequence(next, async (stage, index) => {
    const { id, ...fields } = stage;
    const values = { ...fields, entity_type: entityType, name_key: stageKey(stage.name), sort_order: index };
    if (id) await LeadStageModel.updateOne({ _id: id }, { $set: values }, { session });
    else await LeadStageModel.create([values], { session });
  });
}

/**
 * One updateOne per lead so the change log (and the funnel's stage history)
 * records every move. Deliberately outside a transaction: the change log reads
 * the lead back without the session, so a move inside an uncommitted
 * transaction would be logged as no change. Each write is atomic on its own and
 * only moves a lead still in the old stage, so a retried save finishes the rest.
 */
async function moveLeads(entityType: CrmLeadEntityType, moves: LeadMove[]): Promise<number> {
  const model = leadModel(entityType);
  const targets = await Promise.all(moves.map(async (move) => ({ move, ids: await model.find({ lead_status: move.from }).select('_id').lean() })));
  const total = targets.reduce((n, t) => n + t.ids.length, 0);
  if (total > MAX_LEADS_MOVED) {
    throw leadStageService.stageError(`This save would move ${total} leads; at most ${MAX_LEADS_MOVED} can move at once.`, 'TOO_MANY_LEADS');
  }
  const writes = targets.flatMap(({ move, ids }) => ids.map(({ _id }) => ({ _id, move })));
  await inSequence(writes, async ({ _id, move }) => {
    await model.updateOne({ _id, lead_status: move.from }, { $set: { lead_status: move.to } });
  });
  return total;
}

/**
 * Saves a lead type's whole stage list in order, moving the leads of renamed and
 * removed stages with it. Everything is checked before anything is written; the
 * leads move first, so a save that fails part-way leaves the old list in place
 * and the same save, run again, moves the leads left and then writes the list.
 */
export async function saveLeadStages(input: SaveStagesInput, actorId: string): Promise<PublicStage[]> {
  const next = assertValid(input.stages);
  const current = await leadStageService.list(input.entity_type);
  const counts = await leadStageService.leadCounts(input.entity_type);
  const moves = planMoves(current, next, counts, input.reassign ?? []);
  const moved = await moveLeads(input.entity_type, moves);
  await withTransaction((session) => writeStages(input.entity_type, current, next, session));
  leadStageService.forget(input.entity_type);
  logs.server.info('crm-lead-stages', 'saved', { entity_type: input.entity_type, stages: next.length, moves: moves.length, leads_moved: moved, by: actorId });
  return leadStageService.list(input.entity_type);
}
