import { z } from 'zod';
import {
  CRM_STAGE_LIMITS as L,
  CRM_STAGE_OUTCOMES,
  CRM_STAGE_PHASES,
  CRM_STAGE_TONES,
  type CrmStageDraft,
} from '@duncit/utils';

import type { Translate } from './translate';

/**
 * CRM › Leads › Settings › Lead Stages: one lead type's whole pipeline, the
 * same rules the server's saveCrmLeadStages applies (leadStage.rules.ts) —
 * 2 to 20 stages, names unique, at least one open stage, exactly one Won stage,
 * Won and Lost after every open stage. Shared by the CRM portal and the Duncit
 * CRM app.
 */

const sameName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** A whole number from min to max, or left blank. */
const wholeBetween = (min: number, max: number, message: string) =>
  z.number({ message }).int(message).min(min, message).max(max, message).nullable();

export const makeCrmStageSchema = (t: Translate) =>
  z.object({
    id: z.string().nullable(),
    name: z
      .string()
      .trim()
      .min(1, t('crmFunnel.stages.validation.nameRequired'))
      .max(L.name, t('crmFunnel.stages.validation.nameTooLong', { vars: { max: L.name } })),
    description: z.string().trim().max(L.description, t('crmFunnel.stages.validation.descriptionTooLong', { vars: { max: L.description } })),
    exit_criteria: z.string().trim().max(L.exitCriteria, t('crmFunnel.stages.validation.exitCriteriaTooLong', { vars: { max: L.exitCriteria } })),
    tone: z.enum(CRM_STAGE_TONES),
    phase: z.enum(CRM_STAGE_PHASES),
    outcome: z.enum(CRM_STAGE_OUTCOMES),
    probability: wholeBetween(0, 100, t('crmFunnel.stages.validation.probability')),
    target_days: wholeBetween(1, L.maxTargetDays, t('crmFunnel.stages.validation.targetDays', { vars: { max: L.maxTargetDays } })),
  });

type StageValues = z.infer<ReturnType<typeof makeCrmStageSchema>>;

function listIssues(stages: StageValues[], t: Translate, ctx: z.RefinementCtx): void {
  const onList = (message: string) => ctx.addIssue({ code: 'custom', path: ['stages'], message });
  if (stages.length < L.minStages) onList(t('crmFunnel.stages.validation.tooFew', { vars: { min: L.minStages } }));
  if (stages.length > L.maxStages) onList(t('crmFunnel.stages.validation.tooMany', { vars: { max: L.maxStages } }));
  if (!stages.some((s) => s.outcome === 'OPEN')) onList(t('crmFunnel.stages.validation.noOpen'));
  if (stages.filter((s) => s.outcome === 'WON').length !== 1) onList(t('crmFunnel.stages.validation.wonCount'));
  const lastOpen = stages.map((s) => s.outcome).lastIndexOf('OPEN');
  const firstClosed = stages.findIndex((s) => s.outcome !== 'OPEN');
  if (firstClosed !== -1 && firstClosed < lastOpen) onList(t('crmFunnel.stages.validation.closedBeforeOpen'));
  const seen = new Set<string>();
  stages.forEach((stage, index) => {
    const name = sameName(stage.name);
    if (!name) return;
    if (seen.has(name)) ctx.addIssue({ code: 'custom', path: ['stages', index, 'name'], message: t('crmFunnel.stages.validation.nameDuplicate') });
    seen.add(name);
  });
}

export const makeCrmLeadStagesSchema = (t: Translate) =>
  z
    .object({
      stages: z.array(makeCrmStageSchema(t)),
      /** Where the leads of each removed stage go: a removed stage's name → a stage in the list. */
      reassign: z.array(z.object({ from: z.string(), to: z.string().min(1, t('crmFunnel.stages.validation.reassignRequired')) })),
    })
    .superRefine((values, ctx) => listIssues(values.stages, t, ctx));

export type CrmLeadStagesValues = z.infer<ReturnType<typeof makeCrmLeadStagesSchema>>;

export const crmLeadStagesDefaults = (stages: CrmStageDraft[]): CrmLeadStagesValues => ({ stages, reassign: [] });

/** The values as saveCrmLeadStages takes them: trimmed, no win chance or days on a closed stage. */
export const toSaveCrmLeadStagesInput = (entity_type: string, values: CrmLeadStagesValues) => ({
  entity_type,
  stages: values.stages.map((s) => ({
    id: s.id ?? undefined,
    name: s.name.trim(),
    description: s.description.trim(),
    exit_criteria: s.exit_criteria.trim(),
    tone: s.tone,
    phase: s.outcome === 'OPEN' ? s.phase : 'SALES',
    outcome: s.outcome,
    probability: s.outcome === 'OPEN' ? s.probability : null,
    target_days: s.outcome === 'OPEN' ? s.target_days : null,
  })),
  reassign: values.reassign.filter((r) => r.to),
});

/** The AI-suggestion box: an optional goal, as long as the server allows. */
export const makeCrmStageGoalSchema = (t: Translate) =>
  z.object({ goal: z.string().trim().max(L.goal, t('crmFunnel.stages.validation.goalTooLong', { vars: { max: L.goal } })) });
