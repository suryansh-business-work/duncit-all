import {
  CALL_WORKFLOW_ACTION_KEYS,
  CALL_WORKFLOW_DATA_SOURCE_KEYS,
  CALL_WORKFLOW_NODE_TYPE_KEYS,
  type CallWorkflowNodeDraft,
} from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/** A step's type in words (Say, Ask, …), the portal's step names. */
export const stepTypeLabel = (t: Translate, step: Pick<CallWorkflowNodeDraft, 'type'>) =>
  t(CALL_WORKFLOW_NODE_TYPE_KEYS[step.type]);

/** A step's name in lists and pickers: its label, else its type and id so two of a kind read apart. */
export const stepTitle = (t: Translate, step: CallWorkflowNodeDraft) =>
  step.data.label?.trim() || `${stepTypeLabel(t, step)} (${step.id})`;

/** What a step does, in one line: the data it reads, the action it runs, or its text. */
export function stepSummary(t: Translate, step: CallWorkflowNodeDraft): string {
  const { text, source, action, stage } = step.data;
  if (source) return t(CALL_WORKFLOW_DATA_SOURCE_KEYS[source]);
  if (action) {
    const name = t(CALL_WORKFLOW_ACTION_KEYS[action]);
    return stage ? `${name} · ${stage}` : name;
  }
  return text?.trim() ?? '';
}
