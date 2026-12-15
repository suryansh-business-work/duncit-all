import { z } from 'zod';
import { makeCallWorkflowEdgeSchema } from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/**
 * One branch (an arrow on the portal's canvas): the shared arrow rule
 * (@duncit/forms/schemas, its condition) plus the step it leads to, which the
 * phone picks instead of drawing. A step with several branches needs a
 * condition on each — the shared drawing rule, checked here as the branch is made.
 */
export const makeWorkflowBranchSchema = (t: Translate, source: string, needsCondition: boolean) =>
  makeCallWorkflowEdgeSchema(t)
    .extend({ target: z.string().min(1, t('crmApp.callWorkflow.targetRequired')) })
    .superRefine((branch, ctx) => {
      if (needsCondition && !branch.condition.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['condition'],
          message: t('crm.callWorkflow.validation.branchCondition', { vars: { id: source } }),
        });
      }
    });

export type WorkflowBranchValues = z.infer<ReturnType<typeof makeWorkflowBranchSchema>>;
