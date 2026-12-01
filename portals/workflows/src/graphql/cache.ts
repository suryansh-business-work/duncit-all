import type { TypePolicies } from '@apollo/client';

/** A value that belongs to the object holding it, and is never looked up on its own. */
const EMBEDDED = { keyFields: false } as const;
/** A list that is replaced whole on every read. */
const WHOLE = { merge: false } as const;

/**
 * A step's id is unique only inside its workflow: every one has a `start`. Left
 * to the default, the cache would file them all under `WorkflowNode:start` and
 * paint one workflow with another's steps.
 */
export const typePolicies: TypePolicies = {
  // The shell's default, restated because passing policies replaces it.
  User: { keyFields: ['user_id'] },
  Workflow: { fields: { nodes: WHOLE, edges: WHOLE, inputs: WHOLE, issues: WHOLE, trusted_steps: WHOLE } },
  WorkflowRun: { fields: { nodes: WHOLE, edges: WHOLE, steps: WHOLE } },
  WorkflowNode: EMBEDDED,
  WorkflowEdge: EMBEDDED,
};
