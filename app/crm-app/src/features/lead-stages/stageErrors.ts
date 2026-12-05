import { CRM_STAGE_ISSUE_KEYS, CRM_STAGE_LIMITS as L } from '@duncit/utils';

import type { Translate } from '@/i18n/fallback';
import { ApiError, errorMessage } from '@/utils/errors';

/** One reason a save was refused; `stage` is the 1-based stage it is about, when it is about one. */
export interface StageProblem {
  stage: number | null;
  message: string;
}

/** The numbers each refusal's sentence names (the same limits the server checks). */
const ISSUE_VARS: Readonly<Record<string, Record<string, number>>> = {
  TOO_FEW: { min: L.minStages },
  TOO_MANY: { max: L.maxStages },
  NAME_TOO_LONG: { max: L.name },
  DESCRIPTION_TOO_LONG: { max: L.description },
  EXIT_CRITERIA_TOO_LONG: { max: L.exitCriteria },
  BAD_TARGET_DAYS: { max: L.maxTargetDays },
};

/** A code's own words (CRM_STAGE_ISSUE_KEYS), or null for a code this app does not know. */
const issueWords = (t: Translate, code: unknown): string | null => {
  if (typeof code !== 'string') return null;
  const key = CRM_STAGE_ISSUE_KEYS[code];
  return key ? t(key, { vars: ISSUE_VARS[code] }) : null;
};

/** One `extensions.issues` entry ({ code, index, message }) as a problem to show. */
function issueProblem(t: Translate, issue: unknown): StageProblem | null {
  if (!issue || typeof issue !== 'object') return null;
  const { code, index, message } = issue as Record<string, unknown>;
  const words = issueWords(t, code) ?? (typeof message === 'string' ? message : null);
  if (!words) return null;
  return { stage: typeof index === 'number' ? index + 1 : null, message: words };
}

/**
 * Why saveCrmLeadStages refused, in the app's words: the server's
 * BAD_USER_INPUT answer carries `reason` (INVALID_STAGES, STAGE_HAS_LEADS,
 * TOO_MANY_LEADS, UNKNOWN_STAGE_ID) and, for INVALID_STAGES, one issue per
 * broken rule. A reason or code this app has no words for is shown as the
 * server worded it; anything else as the generic "could not be saved".
 */
export function stageSaveProblems(error: unknown, t: Translate): StageProblem[] {
  const fallback = errorMessage(error, t('crmFunnel.stages.saveFailed'));
  const extensions = error instanceof ApiError ? error.extensions : undefined;
  const issues = Array.isArray(extensions?.issues) ? extensions.issues : [];
  const problems = issues
    .map((issue) => issueProblem(t, issue))
    .filter((problem): problem is StageProblem => problem !== null);
  if (problems.length > 0) return problems;
  return [{ stage: null, message: issueWords(t, extensions?.reason) ?? fallback }];
}
