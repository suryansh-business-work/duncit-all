import { makeMoveLeadsSchema, moveLeadsDefaults as sharedDefaults, type MoveLeadsValues } from '@duncit/forms/schemas';
import type { Translate } from './move-leads.types';

/*
  Which lead type leads move from and to. The rules live in @duncit/forms/schemas
  (move-leads), shared with the Duncit CRM app; these are the portal's names.
*/
export const moveLeadsSchema = (t: Translate) => makeMoveLeadsSchema(t);

export const moveLeadsDefaults: MoveLeadsValues = sharedDefaults;
