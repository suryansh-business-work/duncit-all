import type { Translate } from '@duncit/shell';
import { CRM_STAGE_ISSUE_KEYS, CRM_STAGE_LIMITS as L, firstGraphQLError, parseApiError } from '@duncit/utils';
import type { StageIssueField, StageSaveFailure } from './lead-stages.types';

/** The numbers each refusal's copy names. */
const ISSUE_VARS: Readonly<Record<string, Record<string, number>>> = {
  TOO_FEW: { min: L.minStages },
  TOO_MANY: { max: L.maxStages },
  NAME_TOO_LONG: { max: L.name },
  DESCRIPTION_TOO_LONG: { max: L.description },
  EXIT_CRITERIA_TOO_LONG: { max: L.exitCriteria },
  BAD_TARGET_DAYS: { max: L.maxTargetDays },
};

/** Issues that belong to one stage's field rather than to the whole list. */
const ISSUE_FIELD: Readonly<Record<string, StageIssueField>> = {
  NAME_REQUIRED: 'name',
  NAME_TOO_LONG: 'name',
  NAME_DUPLICATE: 'name',
  DESCRIPTION_TOO_LONG: 'description',
  EXIT_CRITERIA_TOO_LONG: 'exit_criteria',
  BAD_PROBABILITY: 'probability',
  BAD_TARGET_DAYS: 'target_days',
};

interface StageIssue {
  code: string;
  index?: number | null;
  message: string;
}

const isIssue = (value: unknown): value is StageIssue =>
  typeof value === 'object' && value !== null && typeof (value as StageIssue).code === 'string' && typeof (value as StageIssue).message === 'string';

/**
 * A refused saveCrmLeadStages, read for the form: each `extensions.issues`
 * entry in the CRM's own words (the server's message when this build has no
 * copy for the code), on its stage's field when it names one; otherwise the
 * refusal's `reason` (STAGE_HAS_LEADS, TOO_MANY_LEADS, …) or the server's message.
 */
export function readStageFailure(error: unknown, t: Translate): StageSaveFailure {
  const extensions = firstGraphQLError(error)?.extensions ?? {};
  const say = (code: string, fallback: string) => {
    const key = CRM_STAGE_ISSUE_KEYS[code];
    return key ? t(key, { vars: ISSUE_VARS[code] }) : fallback;
  };
  const issues = Array.isArray(extensions.issues) ? extensions.issues.filter(isIssue) : [];
  if (issues.length === 0) {
    const reason = typeof extensions.reason === 'string' ? extensions.reason : '';
    return { fieldIssues: [], messages: [say(reason, parseApiError(error, t('crmFunnel.stages.saveFailed')))] };
  }
  const failure: StageSaveFailure = { fieldIssues: [], messages: [] };
  for (const issue of issues) {
    const message = say(issue.code, issue.message);
    const field = ISSUE_FIELD[issue.code];
    if (field && typeof issue.index === 'number') failure.fieldIssues.push({ index: issue.index, field, message });
    else failure.messages.push(message);
  }
  return failure;
}
