import { GraphQLError } from 'graphql';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_LABELS, LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { leadStageService, type PublicStage } from './leadStage.service';
import { stageKey } from './leadStage.rules';

/**
 * A lead only moves forward through its pipeline: once saved in a stage, the
 * stages before it can no longer be picked — by the lead forms, the Duncit CRM
 * app's post-call screen, the MCP or anything else that saves a lead. A lead
 * whose status is not one of the stages (renamed away) may go anywhere.
 */

export interface LeadStatusChoice {
  name: string;
  outcome: PublicStage['outcome'];
  allowed: boolean;
}

export interface LeadStatusState {
  entity_type: CrmLeadEntityType;
  id: string;
  lead_status: string;
  stages: LeadStatusChoice[];
}

interface StatusModel {
  findById(id: string): { select(fields: string): { lean<T>(): Promise<T | null> } };
  findOneAndUpdate(filter: object, update: object, options: object): { lean<T>(): Promise<T | null> };
}

const modelOf = (entityType: CrmLeadEntityType) => LEAD_MODELS[entityType] as unknown as StatusModel;

const indexOf = (stages: readonly PublicStage[], name: string | null | undefined) =>
  name ? stages.findIndex((s) => stageKey(s.name) === stageKey(name)) : -1;

const notFound = (entityType: CrmLeadEntityType) =>
  new GraphQLError(`${LEAD_LABELS[entityType]} not found`, { extensions: { code: 'NOT_FOUND' } });

/** The lead's stored status, or a NOT_FOUND error. */
async function savedStatus(entityType: CrmLeadEntityType, id: string): Promise<string> {
  const doc = await modelOf(entityType).findById(id).select('lead_status').lean<{ lead_status?: string | null }>();
  if (!doc) throw notFound(entityType);
  return doc.lead_status ?? '';
}

/** Refuses `next` when it is a stage before `from`. */
function assertForward(stages: readonly PublicStage[], from: string, next: string): void {
  const at = indexOf(stages, from);
  const to = indexOf(stages, next);
  if (at > 0 && to >= 0 && to < at) {
    throw leadStageService.stageError(
      `A lead only moves forward: it is in "${stages[at].name}", so "${stages[to].name}" can no longer be picked.`,
      'EARLIER_STAGE',
      { field: 'lead_status' }
    );
  }
}

const stateOf = (entityType: CrmLeadEntityType, id: string, status: string, stages: readonly PublicStage[]): LeadStatusState => {
  const at = indexOf(stages, status);
  return {
    entity_type: entityType,
    id,
    lead_status: status,
    stages: stages.map((s, index) => ({ name: s.name, outcome: s.outcome, allowed: at <= 0 || index >= at })),
  };
};

export const leadStatusService = {
  /** An update's input with its status checked against the stages and against where the lead stands now. */
  async withUpdateStatus<T extends object>(entityType: CrmLeadEntityType, id: string, input: T): Promise<T> {
    const safe = await leadStageService.withStatus(entityType, input, 'UPDATE');
    const next = (safe as { lead_status?: string }).lead_status;
    if (next) assertForward(await leadStageService.cached(entityType), await savedStatus(entityType, id), next);
    return safe;
  },

  /** One lead's status and the stages it may move to. */
  async state(entityType: CrmLeadEntityType, id: string): Promise<LeadStatusState> {
    const status = await savedStatus(entityType, id);
    return stateOf(entityType, id, status, await leadStageService.cached(entityType));
  },

  /**
   * Moves one lead to another stage, forward only. Only `lead_status` is
   * written, and only while the lead still holds the status that was checked,
   * so a change made meanwhile by someone else is never overwritten.
   */
  async set(entityType: CrmLeadEntityType, id: string, status: string): Promise<LeadStatusState> {
    const next = await leadStageService.resolveStatus(entityType, status, 'UPDATE');
    if (!next) throw leadStageService.stageError('Pick the stage to move the lead to.', 'STAGE_REQUIRED', { field: 'lead_status' });
    const from = await savedStatus(entityType, id);
    const stages = await leadStageService.cached(entityType);
    assertForward(stages, from, next);
    if (stageKey(from) !== stageKey(next)) {
      const filter = from ? { _id: id, lead_status: from } : { _id: id };
      const moved = await modelOf(entityType).findOneAndUpdate(filter, { $set: { lead_status: next } }, { new: true }).lean();
      if (!moved) {
        throw new GraphQLError('This lead was changed by someone else a moment ago. Open it again and pick the stage once more.', {
          extensions: { code: 'CONFLICT', reason: 'STATUS_CHANGED' },
        });
      }
      await leadQualityService.refreshAfterSave(entityType, id, 'UPDATE');
    }
    return stateOf(entityType, id, next, stages);
  },
};
