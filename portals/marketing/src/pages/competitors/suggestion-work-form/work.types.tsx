import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';
import { LEVELS, SUGGESTION_STATUSES, type Level, type Suggestion, type SuggestionStatus } from '../types';

/** What a person decides about a suggestion; '' stands for nobody and for no date. */
export interface WorkFormValues {
  status: SuggestionStatus;
  impact: Level;
  effort: Level;
  assignee_id: string;
  due_at: string;
  note: string;
}

export const workSchema = (t: Translate = fallbackT) =>
  z.object({
    status: z.enum(SUGGESTION_STATUSES),
    impact: z.enum(LEVELS),
    effort: z.enum(LEVELS),
    assignee_id: z.string(),
    due_at: z.string(),
    note: z.string().trim().max(LIMITS.notes, t('marketing.competitors.form.tooLong', { vars: { max: String(LIMITS.notes) } })),
  });

export const toWorkValues = (suggestion: Suggestion): WorkFormValues => ({
  status: suggestion.status,
  impact: suggestion.impact,
  effort: suggestion.effort,
  assignee_id: suggestion.assignee_id ?? '',
  due_at: suggestion.due_at ?? '',
  note: suggestion.note,
});

export const toWorkInput = (values: WorkFormValues) => ({ ...values, assignee_id: values.assignee_id || null, due_at: values.due_at || null });

export interface WorkFormProps {
  suggestion: Suggestion;
  busy: boolean;
  onSubmit: (input: ReturnType<typeof toWorkInput>) => Promise<boolean>;
}
