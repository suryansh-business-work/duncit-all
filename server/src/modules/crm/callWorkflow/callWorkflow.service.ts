import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { CALL_WORKFLOW_LIMITS, type CallWorkflowDataSource } from './callWorkflow.constants';
import { CallWorkflowModel } from './callWorkflow.model';
import { parseCallWorkflow, type CallWorkflowGraph } from './callWorkflow.graph';
import { readSources, type CallLeadContext } from './callWorkflow.data';
import { workflowInstructions, type DescribedWorkflow } from './callWorkflow.describe';

/** A stored workflow: every field below is written by save(), with the schema's defaults. */
interface WorkflowRow {
  _id: unknown;
  name: string;
  description: string;
  entry_conditions: string;
  is_active: boolean;
  graph: CallWorkflowGraph;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicCallWorkflow extends DescribedWorkflow {
  description: string;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const pub = (row: WorkflowRow): PublicCallWorkflow => ({
  id: String(row._id),
  name: row.name,
  description: row.description,
  entry_conditions: row.entry_conditions,
  is_active: row.is_active,
  graph: { nodes: row.graph.nodes, edges: row.graph.edges },
  created_by: row.created_by,
  updated_by: row.updated_by,
  created_at: row.created_at.toISOString(),
  updated_at: row.updated_at.toISOString(),
});

const notFound = () => new GraphQLError('Call workflow not found', { extensions: { code: 'NOT_FOUND' } });

async function findRow(id: string): Promise<WorkflowRow | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return CallWorkflowModel.findById(id).lean<WorkflowRow>();
}

/** The sources a call should know before it starts: the lead itself, plus whatever a data node reads. */
export function sourcesFor(workflows: readonly DescribedWorkflow[]): CallWorkflowDataSource[] {
  const sources = new Set<CallWorkflowDataSource>(['lead_profile']);
  for (const workflow of workflows) for (const node of workflow.graph.nodes) if (node.type === 'data' && node.data.source) sources.add(node.data.source);
  return [...sources];
}

export interface CallWorkflowFilter {
  is_active?: boolean | null;
  search?: string | null;
}

export const callWorkflowService = {
  async list(filter: CallWorkflowFilter = {}): Promise<PublicCallWorkflow[]> {
    const query: Record<string, unknown> = {};
    if (typeof filter.is_active === 'boolean') query.is_active = filter.is_active;
    const term = filter.search?.trim();
    if (term) {
      const rx = escapedSearchRegex(term.slice(0, 100));
      query.$or = [{ name: rx }, { description: rx }, { entry_conditions: rx }];
    }
    const rows = await CallWorkflowModel.find(query).sort({ is_active: -1, name: 1 }).lean<WorkflowRow[]>();
    return rows.map(pub);
  },

  async get(id: string): Promise<PublicCallWorkflow | null> {
    const row = await findRow(id);
    return row ? pub(row) : null;
  },

  /** Create (no id) or replace a workflow; the whole drawing is checked first. */
  async save(input: unknown, by: string): Promise<PublicCallWorkflow> {
    const clean = parseCallWorkflow(input);
    const fields = {
      name: clean.name,
      description: clean.description ?? '',
      entry_conditions: clean.entry_conditions,
      graph: clean.graph,
      updated_by: by,
      ...(typeof clean.is_active === 'boolean' ? { is_active: clean.is_active } : {}),
    };
    if (!clean.id) {
      const created = await CallWorkflowModel.create({ ...fields, created_by: by });
      return pub(created.toObject<WorkflowRow>());
    }
    if (!Types.ObjectId.isValid(clean.id)) throw notFound();
    const saved = await CallWorkflowModel.findByIdAndUpdate(clean.id, { $set: fields }, { new: true }).lean<WorkflowRow>();
    if (!saved) throw notFound();
    return pub(saved);
  },

  async setActive(id: string, isActive: boolean, by: string): Promise<PublicCallWorkflow> {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const saved = await CallWorkflowModel.findByIdAndUpdate(id, { $set: { is_active: isActive, updated_by: by } }, { new: true }).lean<WorkflowRow>();
    if (!saved) throw notFound();
    return pub(saved);
  },

  /** Removed for good, as Static Content prompts are: a call already running keeps the copy it loaded. */
  async remove(id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const removed = await CallWorkflowModel.findByIdAndDelete(id).lean();
    if (!removed) throw notFound();
    return true;
  },

  /** The active workflows an AI call is offered, A–Z, capped. */
  async activeForCall(): Promise<PublicCallWorkflow[]> {
    const rows = await CallWorkflowModel.find({ is_active: true }).sort({ name: 1 }).limit(CALL_WORKFLOW_LIMITS.per_call).lean<WorkflowRow[]>();
    return rows.map(pub);
  },

  /**
   * What one workflow would give the AI on a call with this lead — its live
   * data and the exact instructions — without placing a call.
   */
  async preview(input: { id: string; entity_type: CrmLeadEntityType; lead_id: string }, agentId: string) {
    const workflow = await this.get(input.id);
    if (!workflow) throw notFound();
    const ctx: CallLeadContext = { entity_type: input.entity_type, lead_id: input.lead_id, agent_id: agentId };
    const data = await readSources(sourcesFor([workflow]), ctx);
    if (data[0].value.found !== true) throw new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } });
    return {
      workflow_id: workflow.id,
      entity_type: input.entity_type,
      lead_id: input.lead_id,
      data: data.map((item) => ({ source: item.source, value: JSON.stringify(item.value) })),
      instructions: workflowInstructions([workflow], data, true),
    };
  },
};
