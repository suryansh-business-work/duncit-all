import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { ManualTaskStatus } from '../manual-tasks/manualTasks.queries';
import { MANUAL_TASK_LIMITS } from '../manual-task-form';

export interface ManualTaskCloseValues {
  note: string;
}

export const manualTaskCloseSchema = (t: Translate) =>
  z.object({
    note: z.string().trim().max(MANUAL_TASK_LIMITS.note, t('marketing.socialTasks.tooLong', { vars: { max: MANUAL_TASK_LIMITS.note } })),
  });

export interface ManualTaskCloseFormProps {
  /** The task's status now: an open one can be marked done or skipped, a closed one reopened. */
  status: ManualTaskStatus;
  onSubmit: (status: ManualTaskStatus, note: string) => Promise<void> | void;
}
