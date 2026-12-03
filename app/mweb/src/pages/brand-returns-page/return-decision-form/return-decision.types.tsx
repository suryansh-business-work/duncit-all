import type { ReturnDecision, ReturnDecisionValues } from '@duncit/forms/schemas';

export type ReturnDecisionFormValues = ReturnDecisionValues;

export interface ReturnDecisionFormProps {
  decision: ReturnDecision;
  busy: boolean;
  onSubmit: (values: ReturnDecisionFormValues) => void;
  onCancel: () => void;
}
