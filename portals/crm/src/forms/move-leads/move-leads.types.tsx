import type { useTranslation } from '@duncit/shell';
import {
  makeMoveLeadsSchema,
  moveLeadsDefaults as sharedDefaults,
  type MoveLeadsSubmit,
  type MoveLeadsValues,
  type MoveLeadType,
} from '@duncit/forms/schemas';

export type Translate = ReturnType<typeof useTranslation>['t'];

/*
  Which lead type leads move from and to. The rules live in @duncit/forms/schemas
  (move-leads), shared with the Duncit CRM app; these are the portal's names.
*/
export const moveLeadsSchema = (t: Translate) => makeMoveLeadsSchema(t);

export const moveLeadsDefaults: MoveLeadsValues = sharedDefaults;

export interface MoveLeadsFormProps {
  busy: boolean;
  /** How many leads are ticked in the list below; the form cannot submit with none. */
  selectedCount: number;
  /** Called with every change of From, so the list shows that type's leads. */
  onFromChange: (from: MoveLeadType) => void;
  onSubmit: (values: MoveLeadsSubmit) => void;
}

export type { MoveLeadsSubmit, MoveLeadsValues };
