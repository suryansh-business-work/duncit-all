import { GraphQLError } from 'graphql';
import { Error as MongooseError, Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { withTransaction } from '@utils/mongoTransaction';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_LABELS, LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { namesForNote, recordsLeftBehind, repointLinkedRecords, unlinkHostFromVenues } from './leadMove.linked';
import { buildMovedLead, MOVE_LIMITS, moveProblem } from './leadMove.rules';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';

/**
 * Move CRM leads to another lead type — a host lead filed under venue leads
 * becomes a host lead. CRM › Tools › Move leads and the MCP tool
 * move_crm_leads both land here, through the same resolver.
 *
 * Each lead moves in its own transaction: it is written into the target type
 * under the SAME id, every record that hangs off it is re-pointed, and only
 * then is it removed from the old type — so a failure leaves it where it was,
 * and a retry of a lead that already moved reports it as skipped. No duplicate
 * check runs: a move adds no phone, email or website the CRM did not already
 * hold. The global change log records the create and the delete with the
 * person behind them.
 */

const LOG = 'crm-lead-move';

export type MoveOutcome = 'MOVED' | 'SKIPPED' | 'FAILED';

export interface MoveInput {
  from: string;
  to: string;
  lead_ids: readonly string[];
  reason?: string | null;
}

export interface MoveActor {
  id: string;
  name: string;
}

export interface MoveRow {
  lead_id: string;
  name: string;
  outcome: MoveOutcome;
  /** Why it was skipped or failed; empty when it moved. */
  reason: string;
  /** Fields the target type has no place for, written into the lead's notes. */
  carried_fields: string[];
}

export interface MoveResult {
  from: CrmLeadEntityType;
  to: CrmLeadEntityType;
  moved: number;
  skipped: number;
  failed: number;
  rows: MoveRow[];
}

interface MovePlan {
  from: CrmLeadEntityType;
  to: CrmLeadEntityType;
  ids: string[];
  reason: string;
}

type StoredLead = Record<string, unknown>;

/** The model calls a move makes; the five lead models differ only in their document type. */
interface LeadStore {
  schema: { path(path: string): unknown };
  findById(id: Types.ObjectId): { session(session: ClientSession | null): { lean(): PromiseLike<StoredLead | null> } };
  create(docs: StoredLead[], options: { session?: ClientSession; timestamps: boolean }): PromiseLike<unknown>;
  deleteOne(filter: Record<string, unknown>, options: { session?: ClientSession }): PromiseLike<unknown>;
}

const storeOf = (type: CrmLeadEntityType) => LEAD_MODELS[type] as unknown as LeadStore;

const isLeadType = (value: string): value is CrmLeadEntityType => (CRM_LEAD_ENTITY_TYPES as readonly string[]).includes(value);

function refuse(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** A CRM lead type, or a refusal naming the field that held something else. */
export function leadTypeOf(value: string, field: string): CrmLeadEntityType {
  if (isLeadType(value)) return value;
  return refuse(`${field}: "${value}" is not a CRM lead type.`);
}

/** The request as the move runs it, or a refusal naming what is wrong. */
export function checkMoveInput(input: MoveInput): MovePlan {
  const from = leadTypeOf(String(input.from ?? ''), 'from');
  const to = leadTypeOf(String(input.to ?? ''), 'to');
  if (from === to) refuse('Pick a different lead type to move the leads to.');
  const ids = [...new Set((input.lead_ids ?? []).map((id) => String(id).trim()).filter(Boolean))];
  if (ids.length === 0) refuse('Pick at least one lead to move.');
  if (ids.length > MOVE_LIMITS.leads) refuse(`Move at most ${MOVE_LIMITS.leads} leads at a time.`);
  if (ids.some((id) => id.length > MOVE_LIMITS.idLength)) refuse('One of the lead ids is not valid.');
  const reason = (input.reason ?? '').trim();
  if (reason.length > MOVE_LIMITS.reason) refuse(`Keep the reason under ${MOVE_LIMITS.reason} characters.`);
  return { from, to, ids, reason };
}

const nameOf = (lead: StoredLead, type: CrmLeadEntityType) => String(lead[LEAD_NAME_FIELDS[type]] ?? '');
const plural = (type: CrmLeadEntityType) => `${LEAD_LABELS[type].toLowerCase()}s`;
const row = (lead_id: string, name: string, outcome: MoveOutcome, reason: string, carried_fields: string[] = []): MoveRow => ({
  lead_id,
  name,
  outcome,
  reason,
  carried_fields,
});

/** The lead is not of the source type: already moved (a retry, or someone else), or not there at all. */
async function notInSource(plan: MovePlan, leadId: Types.ObjectId, session?: ClientSession): Promise<MoveRow> {
  const already = await storeOf(plan.to).findById(leadId).session(session ?? null).lean();
  if (already) return row(String(leadId), nameOf(already, plan.to), 'SKIPPED', `Already one of the ${plural(plan.to)}.`);
  return row(String(leadId), '', 'FAILED', `Not found among the ${plural(plan.from)}.`);
}

async function moveInSession(plan: MovePlan, leadId: Types.ObjectId, actor: MoveActor, session?: ClientSession): Promise<MoveRow> {
  const id = String(leadId);
  const source = await storeOf(plan.from).findById(leadId).session(session ?? null).lean();
  if (!source) return notInSource(plan, leadId, session);
  const name = nameOf(source, plan.from);
  const problem = moveProblem(plan.to, source);
  if (problem) return row(id, name, 'FAILED', problem);

  const target = storeOf(plan.to);
  const hasPath = (path: string) => Boolean(target.schema.path(path));
  const names = await namesForNote(source, hasPath, session);
  const linkedVenueNames = plan.from === 'HOST_LEAD' ? await unlinkHostFromVenues(leadId, session) : [];
  const leftBehind = await recordsLeftBehind(plan.from, plan.to, leadId, session);
  const [fromStages, toStages] = await Promise.all([leadStageService.names(plan.from), leadStageService.names(plan.to)]);
  const { doc, carried } = buildMovedLead(source, {
    from: plan.from,
    to: plan.to,
    hasPath,
    stages: { from: fromStages, to: toStages },
    movedAt: new Date(),
    actorName: actor.name,
    reason: plan.reason,
    names,
    linkedVenueNames,
    leftBehind,
  });

  // A copy an earlier attempt left half-way (a database without transactions) is replaced, never doubled.
  await target.deleteOne({ _id: leadId }, { session });
  await target.create([doc], { session, timestamps: false });
  await repointLinkedRecords(plan.from, plan.to, leadId, session);
  // Its score is worked out again under the new type's model once the move is in.
  await leadQualityService.removeForLead(plan.from, id, session);
  await storeOf(plan.from).deleteOne({ _id: leadId }, { session });
  return row(id, name, 'MOVED', '', carried);
}

/** What a person can act on when a move fails; the detail goes to the log. */
function failureReason(error: unknown): string {
  if (error instanceof MongooseError.ValidationError) {
    return `The lead is missing what a lead of this type needs: ${Object.keys(error.errors).join(', ')}.`;
  }
  if (error instanceof GraphQLError) return error.message;
  return 'The lead could not be moved. Try again.';
}

async function afterFailure(plan: MovePlan, leadId: Types.ObjectId, error: unknown): Promise<MoveRow> {
  logs.server.error(LOG, 'move', { error, from: plan.from, to: plan.to, lead_id: String(leadId), msg: 'lead move rolled back' });
  // Two people moving the same lead: the second write collides with the first, which already moved it.
  if (isDuplicateKeyError(error)) {
    const state = await notInSource(plan, leadId);
    if (state.outcome === 'SKIPPED') return state;
    return row(String(leadId), '', 'FAILED', 'Someone else is moving this lead right now. Try again in a moment.');
  }
  return row(String(leadId), '', 'FAILED', failureReason(error));
}

async function moveOne(plan: MovePlan, id: string, actor: MoveActor): Promise<MoveRow> {
  if (!Types.ObjectId.isValid(id)) return row(id, '', 'FAILED', 'Not a valid lead id.');
  const leadId = new Types.ObjectId(id);
  let moved: MoveRow;
  try {
    moved = await withTransaction((session) => moveInSession(plan, leadId, actor, session));
  } catch (error) {
    return afterFailure(plan, leadId, error);
  }
  if (moved.outcome === 'MOVED') await leadQualityService.refreshAfterSave(plan.to, id, 'CREATE');
  return moved;
}

/** Move each lead in turn (one transaction per lead) and say how each one went. */
export async function moveLeads(input: MoveInput, actor: MoveActor): Promise<MoveResult> {
  const plan = checkMoveInput(input);
  const rows: MoveRow[] = [];
  for (const id of plan.ids) rows.push(await moveOne(plan, id, actor));
  const count = (outcome: MoveOutcome) => rows.filter((each) => each.outcome === outcome).length;
  const result = { from: plan.from, to: plan.to, moved: count('MOVED'), skipped: count('SKIPPED'), failed: count('FAILED'), rows };
  logs.server.info(LOG, 'moved', { from: plan.from, to: plan.to, moved: result.moved, skipped: result.skipped, failed: result.failed });
  return result;
}
