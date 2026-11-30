import type { WaAiFilterValues } from '@duncit/forms/schemas';

export interface WaAiFilterFormProps {
  busy: boolean;
  onSubmit: (values: WaAiFilterValues) => void;
}

export type { WaAiFilterValues };
