import type { Translate } from '@duncit/forms/schemas';

import { KIND_EDITORS } from '@/features/leads/editor/kinds';
import type { LeadEditorLists } from '@/features/leads/editor/useLeadEditorLists';
import type { LeadFormValues } from '@/features/leads/editor/values';
import type { LeadKind } from '@/features/leads/leadKinds';

/** The portal's own rules for this kind (@duncit/forms/schemas) — the app validates exactly what the portal does. */
export const makeLeadSchema = (kind: LeadKind, t: Translate) => KIND_EDITORS[kind].schema(t);

export interface LeadFormProps {
  kind: LeadKind;
  /** Null id = a new lead. */
  leadId: string | null;
  initial: LeadFormValues;
  lists: LeadEditorLists;
  /** Saves and leaves; throws what the server refused. */
  onSubmit: (values: LeadFormValues) => Promise<void>;
  /** Saves and stays on the form. */
  onSubmitAndContinue: (values: LeadFormValues) => Promise<void>;
  /** Said after Save and continue, until closed or the next save. */
  notice: string | null;
  onCloseNotice: () => void;
  /** Opens a lead the duplicate check found. */
  onOpenLead: (kind: LeadKind, id: string) => void;
  /** A line above the fields (how a new lead is filled in). */
  intro?: string;
}

export type { LeadEditorLists, LeadFormValues };
