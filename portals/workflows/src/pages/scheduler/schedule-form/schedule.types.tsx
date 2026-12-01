import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { parseJson } from '../../../lib/format';
import type { Schedule } from '../../../lib/types';
import { cronFields, cronOf, DEFAULT_WHEN, whenOf, type When } from '../cron';

/** The server's own bounds (schedules.service). */
export const SCHEDULE_LIMITS = { nameMax: 80, hoursMax: 23, monthdayMax: 31, maxRuns: 100_000 } as const;

const isObject = (text: string): boolean => {
  const parsed = parseJson(text.trim() || '{}');
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
};

export const buildScheduleSchema = (t: Translate) => {
  const within = (min: number, max: number) => {
    const message = t('workflows.settings.range', { vars: { min, max } });
    return z.coerce.number().int(t('workflows.settings.whole')).min(min, message).max(max, message);
  };
  return z
    .object({
      workflow_id: z.string().min(1, t('workflows.schedule.chooseWorkflow')),
      name: z.string().trim().max(SCHEDULE_LIMITS.nameMax, t('workflows.create.nameLong', { vars: { max: SCHEDULE_LIMITS.nameMax } })),
      repeat: z.enum(['HOURS', 'DAILY', 'WEEKLY', 'MONTHLY', 'CRON']),
      hours: within(1, SCHEDULE_LIMITS.hoursMax),
      time: z.string(),
      weekday: z.string(),
      monthday: within(1, SCHEDULE_LIMITS.monthdayMax),
      cron: z.string(),
      timezone: z.string(),
      enabled: z.boolean(),
      inputs_json: z.string().refine(isObject, t('workflows.step.badJson')),
      starts_at: z.date().nullable(),
      ends_at: z.date().nullable(),
      max_runs: within(0, SCHEDULE_LIMITS.maxRuns),
    })
    .refine((values) => values.repeat !== 'CRON' || cronFields(values.cron).length === 5, { path: ['cron'], message: t('workflows.schedule.cronFormat') })
    .refine((values) => !values.starts_at || !values.ends_at || values.starts_at < values.ends_at, { path: ['ends_at'], message: t('workflows.schedule.endsBeforeStart') });
};

export interface ScheduleValues extends When {
  workflow_id: string;
  name: string;
  timezone: string;
  enabled: boolean;
  inputs_json: string;
  starts_at: Date | null;
  ends_at: Date | null;
  max_runs: number;
}

const dateOf = (iso: string | null): Date | null => (iso ? new Date(iso) : null);

/** A schedule as the form shows it; a new one is every day at nine. */
export function scheduleValues(schedule: Schedule | null, workflowId: string): ScheduleValues {
  if (!schedule) return { ...DEFAULT_WHEN, workflow_id: workflowId, name: '', timezone: '', enabled: true, inputs_json: '', starts_at: null, ends_at: null, max_runs: 0 };
  return {
    ...whenOf(schedule.cron),
    workflow_id: schedule.workflow_id,
    name: schedule.name,
    timezone: schedule.timezone,
    enabled: schedule.enabled,
    inputs_json: schedule.inputs_json === '{}' ? '' : schedule.inputs_json,
    starts_at: dateOf(schedule.starts_at),
    ends_at: dateOf(schedule.ends_at),
    max_runs: schedule.max_runs,
  };
}

/** The form as the API takes it. */
export const scheduleInput = (values: ScheduleValues) => ({
  workflow_id: values.workflow_id,
  name: values.name,
  cron: cronOf(values),
  timezone: values.timezone || null,
  enabled: values.enabled,
  inputs_json: values.inputs_json.trim() || '{}',
  starts_at: values.starts_at?.toISOString() ?? null,
  ends_at: values.ends_at?.toISOString() ?? null,
  max_runs: values.max_runs,
});

export interface ScheduleFormProps {
  formId: string;
  schedule: Schedule | null;
  /** Chosen already, when it was opened from a workflow. */
  workflowId: string;
  workflows: readonly { id: string; name: string }[];
  onSubmit: (values: ScheduleValues) => Promise<void>;
}
