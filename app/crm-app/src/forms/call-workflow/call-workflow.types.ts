/** A Dynamic Content workflow's own fields — the shared rule (@duncit/forms/schemas), as the portal checks it. */
export {
  callWorkflowDetailsDefaults,
  makeCallWorkflowDetailsSchema,
  type CallWorkflowDetailsValues,
  type CallWorkflowIssue,
} from '@duncit/forms/schemas';

/** The workflow's own fields; every other issue path belongs to the drawing. */
export const CALL_WORKFLOW_DETAIL_FIELDS = ['name', 'description', 'entry_conditions'] as const;
export type CallWorkflowDetailField = (typeof CALL_WORKFLOW_DETAIL_FIELDS)[number];

export const isDetailField = (field: string): field is CallWorkflowDetailField =>
  (CALL_WORKFLOW_DETAIL_FIELDS as readonly string[]).includes(field);
