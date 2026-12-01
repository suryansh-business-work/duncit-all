import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { Settings } from '../../../lib/types';

/** The server's own bounds (settings.service). */
export const SETTINGS_BOUNDS = {
  max_parallel_runs: { min: 1, max: 20 },
  max_runs_per_day: { min: 1, max: 10_000 },
  approval_hours: { min: 1, max: 720 },
  retention_days: { min: 7, max: 1095 },
} as const;

export const buildGeneralSchema = (t: Translate) => {
  const within = ({ min, max }: { min: number; max: number }) => {
    const message = t('workflows.settings.range', { vars: { min, max } });
    return z.coerce.number().int(t('workflows.settings.whole')).min(min, message).max(max, message);
  };
  return z.object({
    default_model: z.string(),
    allow_agents: z.boolean(),
    max_parallel_runs: within(SETTINGS_BOUNDS.max_parallel_runs),
    max_runs_per_day: within(SETTINGS_BOUNDS.max_runs_per_day),
    approval_hours: within(SETTINGS_BOUNDS.approval_hours),
    retention_days: within(SETTINGS_BOUNDS.retention_days),
    notify_approvals_email: z.boolean(),
  });
};

export type GeneralValues = Pick<Settings, 'default_model' | 'allow_agents' | 'max_parallel_runs' | 'max_runs_per_day' | 'approval_hours' | 'retention_days' | 'notify_approvals_email'>;

export const generalValues = ({ default_model, allow_agents, max_parallel_runs, max_runs_per_day, approval_hours, retention_days, notify_approvals_email }: Settings): GeneralValues => ({
  default_model,
  allow_agents,
  max_parallel_runs,
  max_runs_per_day,
  approval_hours,
  retention_days,
  notify_approvals_email,
});

export interface GeneralFormProps {
  settings: Settings;
  busy: boolean;
  onSubmit: (values: GeneralValues) => Promise<void>;
}
