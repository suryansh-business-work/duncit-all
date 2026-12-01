import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { linesOf } from '../../../lib/format';
import type { ApprovalMode, Concurrency, Workflow } from '../../../lib/types';

/** The server's own bounds (WORKFLOW_LIMITS). */
export const DETAILS_LIMITS = { nameMin: 2, nameMax: 80, descriptionMax: 600, minutesMax: 120 } as const;

export const nameRule = (t: Translate) =>
  z
    .string()
    .trim()
    .min(DETAILS_LIMITS.nameMin, t('workflows.create.nameShort', { vars: { min: DETAILS_LIMITS.nameMin } }))
    .max(DETAILS_LIMITS.nameMax, t('workflows.create.nameLong', { vars: { max: DETAILS_LIMITS.nameMax } }));

export const descriptionRule = (t: Translate) => z.string().trim().max(DETAILS_LIMITS.descriptionMax, t('workflows.create.descriptionLong', { vars: { max: DETAILS_LIMITS.descriptionMax } }));

export const buildDetailsSchema = (t: Translate) =>
  z.object({
    name: nameRule(t),
    description: descriptionRule(t),
    tags: z.string(),
    approval_mode: z.enum(['ALWAYS', 'RISKY', 'TRUSTED']),
    concurrency: z.enum(['SKIP', 'QUEUE', 'ALLOW']),
    max_minutes: z.coerce.number().int(t('workflows.details.minutesRange')).min(1, t('workflows.details.minutesRange')).max(DETAILS_LIMITS.minutesMax, t('workflows.details.minutesRange')),
    notify_on_failure: z.boolean(),
  });

export interface DetailsValues {
  name: string;
  description: string;
  tags: string;
  approval_mode: ApprovalMode;
  concurrency: Concurrency;
  max_minutes: number;
  notify_on_failure: boolean;
}

export const detailsValues = (workflow: Workflow): DetailsValues => ({
  name: workflow.name,
  description: workflow.description,
  tags: workflow.tags.join('\n'),
  approval_mode: workflow.approval_mode,
  concurrency: workflow.concurrency,
  max_minutes: workflow.max_minutes,
  notify_on_failure: workflow.notify_on_failure,
});

export const detailsInput = (values: DetailsValues) => ({ ...values, tags: linesOf(values.tags) });

export interface DetailsFormProps {
  workflow: Workflow;
  busy: boolean;
  onSubmit: (values: DetailsValues) => Promise<void>;
}
