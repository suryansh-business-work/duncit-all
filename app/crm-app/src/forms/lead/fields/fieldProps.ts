import type { Control, UseFormSetValue } from 'react-hook-form';

import type { FieldOf, FieldType } from '@/features/leads/editor/fields';
import type { LeadEditorLists } from '@/features/leads/editor/useLeadEditorLists';
import type { LeadFormValues } from '@/features/leads/editor/values';
import type { LeadKind } from '@/features/leads/leadKinds';

/** What every control of the lead editor is given. */
export interface LeadFieldContext {
  kind: LeadKind;
  control: Control<LeadFormValues>;
  setValue: UseFormSetValue<LeadFormValues>;
  lists: LeadEditorLists;
}

export interface LeadFieldProps<T extends FieldType> extends LeadFieldContext {
  field: FieldOf<T>;
}

/** The one test id a control of the editor has. */
export const fieldTestId = (name: string): string => `lead-${name}`;

/** A watched form value as a list of text. */
export const listOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** A watched form value as text. */
export const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
