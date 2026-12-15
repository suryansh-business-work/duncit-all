import type { useTranslation } from '@duncit/shell';
import {
  CALL_WORKFLOW_ACTIONS,
  CALL_WORKFLOW_ACTION_KEYS,
  CALL_WORKFLOW_DATA_SOURCES,
  CALL_WORKFLOW_DATA_SOURCE_KEYS,
  type CallWorkflowNodeData,
  type CallWorkflowNodeType,
  type CallWorkflowNodeValues,
} from '@duncit/forms/schemas';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A problem already found on this step (by the save check or the server), shown on its field. */
export interface NodeFieldIssue {
  field: string | null;
  message: string;
}

export interface CallWorkflowNodeFormProps {
  type: CallWorkflowNodeType;
  /** The step's stored settings, filled into the form. */
  settings: CallWorkflowNodeData;
  issues?: readonly NodeFieldIssue[];
  /** Every change, as the settings the step keeps. */
  onChange: (settings: CallWorkflowNodeData) => void;
}

/** The label key of the text field on each type that has one. */
export const TEXT_LABEL_KEYS: Readonly<Partial<Record<CallWorkflowNodeType, string>>> = {
  say: 'crm.callWorkflow.fields.textSay',
  ask: 'crm.callWorkflow.fields.textAsk',
  condition: 'crm.callWorkflow.fields.textCondition',
  end: 'crm.callWorkflow.fields.textEnd',
};

const NODE_FIELDS = ['label', 'text', 'source', 'action', 'stage', 'note', 'callback_in_hours'] as const;

/** Whether an issue names one of the form's own fields (an id or position problem does not). */
export const isNodeField = (field: string | null): field is (typeof NODE_FIELDS)[number] => NODE_FIELDS.some((name) => name === field);

export const sourceOptions = (t: Translate) => CALL_WORKFLOW_DATA_SOURCES.map((value) => ({ value, label: t(CALL_WORKFLOW_DATA_SOURCE_KEYS[value]) }));
export const actionOptions = (t: Translate) => CALL_WORKFLOW_ACTIONS.map((value) => ({ value, label: t(CALL_WORKFLOW_ACTION_KEYS[value]) }));

export type { CallWorkflowNodeValues };
