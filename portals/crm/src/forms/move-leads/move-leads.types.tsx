import type { useTranslation } from '@duncit/shell';
import type { MoveLeadsSubmit, MoveLeadsValues, MoveLeadType } from '@duncit/forms/schemas';

export type Translate = ReturnType<typeof useTranslation>['t'];

export interface MoveLeadsFormProps {
  busy: boolean;
  /** How many leads are ticked in the list below; the form cannot submit with none. */
  selectedCount: number;
  /** Called with every change of From, so the list shows that type's leads. */
  onFromChange: (from: MoveLeadType) => void;
  onSubmit: (values: MoveLeadsSubmit) => void;
}

export type { MoveLeadsSubmit, MoveLeadsValues };
