import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';
import { AREAS, LEVELS, type Area, type Level } from '../types';

export interface SuggestionFormValues {
  title: string;
  detail: string;
  area: Area;
  impact: Level;
  effort: Level;
}

export const BLANK_SUGGESTION: SuggestionFormValues = { title: '', detail: '', area: 'CONTENT', impact: 'MEDIUM', effort: 'MEDIUM' };

export const suggestionSchema = (t: Translate = fallbackT) => {
  const atMost = (max: number) => t('marketing.competitors.form.tooLong', { vars: { max: String(max) } });
  return z.object({
    title: z.string().trim().min(LIMITS.title.min, t('marketing.competitors.form.titleShort')).max(LIMITS.title.max, atMost(LIMITS.title.max)),
    detail: z.string().trim().max(LIMITS.detail, atMost(LIMITS.detail)),
    area: z.enum(AREAS),
    impact: z.enum(LEVELS),
    effort: z.enum(LEVELS),
  });
};

export interface SuggestionFormProps {
  busy: boolean;
  onSubmit: (values: SuggestionFormValues) => Promise<boolean>;
  onCancel: () => void;
}
