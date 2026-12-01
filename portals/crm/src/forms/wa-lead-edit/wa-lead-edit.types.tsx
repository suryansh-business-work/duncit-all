import type { RhfSelectOption } from '@duncit/forms';
import type { WaLeadEditValues } from '@duncit/forms/schemas';

/** Values already used on other leads, offered while typing. */
export interface WaLeadSuggestions {
  cities: string[];
  areas: string[];
  states: string[];
  userTypes: string[];
  languages: string[];
  tags: string[];
}

export interface WaLeadEditFormProps {
  defaultValues: WaLeadEditValues;
  /** The manual lists a lead can be put in. */
  lists: RhfSelectOption[];
  suggestions: WaLeadSuggestions;
  saving: boolean;
  error?: string | null;
  onSubmit: (values: WaLeadEditValues) => void;
}

export type { WaLeadEditValues };
