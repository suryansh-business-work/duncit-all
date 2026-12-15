import type { CallWorkflowEdgeValues } from '@duncit/forms/schemas';

export interface CallWorkflowEdgeFormProps {
  /** The arrow's stored condition, '' when it has none. */
  condition: string;
  /** A problem the save found on this arrow's condition. */
  issue?: string;
  /** Every change, as typed (the save trims it). */
  onChange: (condition: string) => void;
}

export type { CallWorkflowEdgeValues };
