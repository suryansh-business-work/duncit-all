import type { OrderItemIssueFormValues } from '@duncit/utils';

export type { OrderItemIssueFormValues };

export interface OrderItemIssueFormProps {
  /** The item and order the report is about, read above the fields. */
  itemLine: string;
  busy: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (values: OrderItemIssueFormValues) => Promise<void>;
}
