import { GraphQLError } from 'graphql';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { WorkflowSettingsModel, type IWorkflowSettings } from '../models/workflowControl.model';

/** Workflow settings: one row. The safety half is changed only by a person in the console. */

export type WorkflowSettings = Pick<
  IWorkflowSettings,
  | 'paused'
  | 'paused_by'
  | 'paused_at'
  | 'default_model'
  | 'allow_agents'
  | 'max_parallel_runs'
  | 'max_runs_per_day'
  | 'approval_hours'
  | 'retention_days'
  | 'notify_approvals_email'
  | 'always_ask_categories'
  | 'blocked_tools'
  | 'updated_by'
  | 'updated_at'
>;

const KEY = { key: 'default' };

export async function getWorkflowSettings(): Promise<WorkflowSettings> {
  // Hydrated, so a row written before a setting existed still answers with its default.
  const doc = (await WorkflowSettingsModel.findOne(KEY)) ?? new WorkflowSettingsModel();
  return doc.toObject() as WorkflowSettings;
}

const save = async (patch: Partial<WorkflowSettings>, actor: AuthUser): Promise<WorkflowSettings> => {
  await WorkflowSettingsModel.findOneAndUpdate(KEY, { $set: { ...patch, updated_by: actor.id } }, { upsert: true, setDefaultsOnInsert: true, runValidators: true });
  return getWorkflowSettings();
};

const settingsSchema = z.object({
  default_model: z.string().trim().max(80).optional(),
  allow_agents: z.boolean().optional(),
  max_parallel_runs: z.number().int().min(1, 'At least 1 run at a time').max(20, 'At most 20 runs at a time').optional(),
  max_runs_per_day: z.number().int().min(1, 'At least 1 run a day').max(10_000, 'At most 10000 runs a day').optional(),
  approval_hours: z.number().int().min(1, 'At least 1 hour').max(720, 'At most 720 hours').optional(),
  retention_days: z.number().int().min(7, 'At least 7 days').max(1095, 'At most 1095 days').optional(),
  notify_approvals_email: z.boolean().optional(),
});

const safetySchema = z.object({
  always_ask_categories: z.array(z.string().trim().min(1)).max(60),
  blocked_tools: z.array(z.string().trim().min(1)).max(500),
});

/** A refused input, with every message a form would show. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const errors = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`);
  throw new GraphQLError(errors[0], { extensions: { code: 'BAD_USER_INPUT', errors } });
}

const withoutNulls = (input: object): Record<string, unknown> => Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));

export const updateWorkflowSettings = (input: object, actor: AuthUser): Promise<WorkflowSettings> => save(parseInput(settingsSchema, withoutNulls(input)), actor);

export const updateWorkflowSafety = (input: object, actor: AuthUser): Promise<WorkflowSettings> => save(parseInput(safetySchema, input), actor);

/** The kill switch. Off, nothing starts and what is going stops at its next step. */
export const setWorkflowsPaused = (paused: boolean, actor: AuthUser): Promise<WorkflowSettings> =>
  save({ paused, paused_by: paused ? actor.id : '', paused_at: paused ? new Date() : null }, actor);
