import type { WaAddLeadsFormValues } from './wa-add-leads.schema';

export interface WaAddLeadsFormProps {
  /** The manual lists a person can be put in. */
  lists: readonly { id: string; name: string }[];
  /** The lists could not be read; leads can still be added without one. */
  listsFailed?: boolean;
  busy: boolean;
  error?: string | null;
  onSubmit: (values: WaAddLeadsFormValues) => void;
  onCancel: () => void;
}

export type { WaAddLeadsFormValues };
