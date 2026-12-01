import { CronExpressionParser } from 'cron-parser';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { logs } from '@observability/log';
import { getAppTimeZone } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WorkflowModel } from '../models/workflow.model';
import { WorkflowScheduleModel, type IWorkflowSchedule } from '../models/workflowControl.model';
import { WORKFLOW_LIMITS } from '../workflow.constants';
import { parseInput } from './settings.service';

/** When workflows start by themselves: cron, in a time zone, within a window. */

const MINUTE_MS = 60_000;
/** A moment missed by more than this (the server was down) is passed over, not made up for. */
const MISSED_MS = 30 * MINUTE_MS;

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** The next moments a cron names, or an error in words. */
export function nextMoments(cron: string, timezone: string, count: number, from = new Date()): Date[] {
  if (cron.trim().split(/\s+/).length !== 5) throw bad('Write the schedule as five cron fields: minute hour day month weekday');
  try {
    const expression = CronExpressionParser.parse(cron.trim(), { currentDate: from, tz: timezone });
    return Array.from({ length: count }, () => expression.next().toDate());
  } catch {
    throw bad('This is not a cron schedule, or the time zone is not known');
  }
}

/** A schedule is refused when two of its next moments are too close together. */
function assertPace(cron: string, timezone: string): void {
  const moments = nextMoments(cron, timezone, 12);
  const closest = Math.min(...moments.slice(1).map((moment, index) => moment.getTime() - moments[index].getTime()));
  if (closest < WORKFLOW_LIMITS.minScheduleMinutes * MINUTE_MS) throw bad(`A workflow can be scheduled every ${WORKFLOW_LIMITS.minScheduleMinutes} minutes at most`);
}

export function previewCron(cron: string, timezone?: string | null) {
  const zone = timezone || getAppTimeZone();
  assertPace(cron, zone);
  return { timezone: zone, next: nextMoments(cron, zone, 5).map((moment) => moment.toISOString()) };
}

const moment = z.string().trim().nullish().refine((value) => !value || !Number.isNaN(Date.parse(value)), 'This is not a date');

const scheduleInput = z
  .object({
    workflow_id: z.string().refine((id) => Types.ObjectId.isValid(id), 'Choose a workflow'),
    name: z.string().trim().max(80, 'The name can be 80 characters at most').nullish(),
    cron: z.string().trim().min(1, 'Say when it runs'),
    timezone: z.string().trim().nullish(),
    enabled: z.boolean().nullish(),
    inputs_json: z.string().nullish(),
    starts_at: moment,
    ends_at: moment,
    max_runs: z.number().int().min(0).max(100_000).nullish(),
  })
  .refine((input) => !input.starts_at || !input.ends_at || Date.parse(input.starts_at) < Date.parse(input.ends_at), { path: ['ends_at'], message: 'The end must be after the start' });

export function jsonObject(raw: string | null | undefined, field: string): Record<string, unknown> {
  if (!raw?.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw bad(`${field} is not JSON`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw bad(`${field} must be an object`);
  return parsed as Record<string, unknown>;
}

const dateOf = (value: string | null | undefined): Date | null => (value ? new Date(value) : null);

/** When it runs next, or null when it is off, over, or used up. */
export function nextRun(schedule: Pick<IWorkflowSchedule, 'cron' | 'timezone' | 'enabled' | 'starts_at' | 'ends_at' | 'max_runs' | 'run_count'>, now = new Date()): Date | null {
  if (!schedule.enabled || (schedule.max_runs > 0 && schedule.run_count >= schedule.max_runs)) return null;
  const from = schedule.starts_at && schedule.starts_at > now ? new Date(schedule.starts_at.getTime() - 1000) : now;
  const [next] = nextMoments(schedule.cron, schedule.timezone, 1, from);
  return schedule.ends_at && next > schedule.ends_at ? null : next;
}

export async function findSchedule(id: string): Promise<IWorkflowSchedule> {
  const schedule = Types.ObjectId.isValid(id) ? await WorkflowScheduleModel.findById(id) : null;
  if (!schedule) throw new GraphQLError('This schedule is not there any more', { extensions: { code: 'NOT_FOUND' } });
  return schedule;
}

export async function saveSchedule(id: string | null, raw: unknown, actor: AuthUser): Promise<IWorkflowSchedule> {
  const input = parseInput(scheduleInput, raw);
  const timezone = input.timezone || getAppTimeZone();
  assertPace(input.cron, timezone);
  if (!(await WorkflowModel.exists({ _id: input.workflow_id, deleted_at: null }))) throw bad('This workflow is not there any more');
  const schedule = id ? await findSchedule(id) : new WorkflowScheduleModel({ created_by: actor.id });
  Object.assign(schedule, {
    workflow_id: new Types.ObjectId(input.workflow_id),
    name: input.name ?? '',
    cron: input.cron,
    timezone,
    enabled: input.enabled ?? true,
    inputs: jsonObject(input.inputs_json, 'inputs'),
    starts_at: dateOf(input.starts_at),
    ends_at: dateOf(input.ends_at),
    max_runs: input.max_runs ?? 0,
  });
  schedule.next_run_at = nextRun(schedule);
  return schedule.save();
}

export async function setScheduleEnabled(id: string, enabled: boolean): Promise<IWorkflowSchedule> {
  const schedule = await findSchedule(id);
  schedule.enabled = enabled;
  schedule.next_run_at = nextRun(schedule);
  return schedule.save();
}

export async function deleteSchedule(id: string): Promise<boolean> {
  await (await findSchedule(id)).deleteOne();
  return true;
}

async function fire(schedule: IWorkflowSchedule, now: Date): Promise<void> {
  const due = schedule.next_run_at as Date;
  const counted = { ...schedule.toObject(), run_count: schedule.run_count + 1 } as IWorkflowSchedule;
  // Whoever moves it forward starts it: two servers never start the same moment twice.
  const claimed = await WorkflowScheduleModel.findOneAndUpdate({ _id: schedule._id, next_run_at: due, enabled: true }, { $set: { next_run_at: nextRun(counted, now), last_run_at: now }, $inc: { run_count: 1 } });
  if (!claimed) return;
  const note = (last_note: string, last_run_id = '') => WorkflowScheduleModel.updateOne({ _id: schedule._id }, { $set: { last_note, last_run_id } });
  if (now.getTime() - due.getTime() > MISSED_MS) {
    await note('Passed over: the server was away at that time.');
    return;
  }
  try {
    const { startRun } = await import('./runs.service');
    const run = await startRun({ workflowId: String(schedule.workflow_id), inputs: schedule.inputs, mode: 'LIVE', trigger: 'SCHEDULE', scheduleId: String(schedule._id) });
    await note(run.status === 'SKIPPED' ? run.message : '', String(run._id));
  } catch (error) {
    if (!(error instanceof GraphQLError)) logs.server.error('workflow', 'schedule', { error, schedule: String(schedule._id) });
    await note(error instanceof Error ? error.message.slice(0, 300) : 'It could not start.');
  }
}

export async function runDueSchedules(now: Date): Promise<number> {
  const due = await WorkflowScheduleModel.find({ enabled: true, next_run_at: { $lte: now } }).limit(50);
  await inSequence(due, (schedule) => fire(schedule, now));
  return due.length;
}

const TABLE: TableEntityConfig = {
  searchFields: ['name', 'cron', 'timezone', 'last_note'],
  sortFields: { name: 'name', cron: 'cron', enabled: 'enabled', next_run_at: 'next_run_at', last_run_at: 'last_run_at', run_count: 'run_count', created_at: 'created_at' },
  filterFields: {
    workflow_id: { path: 'workflow_id', type: 'enum' },
    enabled: { path: 'enabled', type: 'boolean' },
    next_run_at: { path: 'next_run_at', type: 'date' },
    last_run_at: { path: 'last_run_at', type: 'date' },
    run_count: { path: 'run_count', type: 'number' },
  },
  defaultSort: { next_run_at: 1 },
};

export const schedulesTable = (query: TableQueryInput | null | undefined) => runTableQuery<IWorkflowSchedule>(WorkflowScheduleModel, {}, query, TABLE);
