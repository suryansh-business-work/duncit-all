import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';

export interface SearchFormValues {
  brief: string;
}

export const searchSchema = (t: Translate = fallbackT) =>
  z.object({ brief: z.string().trim().max(LIMITS.brief, t('marketing.competitors.form.tooLong', { vars: { max: String(LIMITS.brief) } })) });

export const BLANK_SEARCH: SearchFormValues = { brief: '' };

export interface SearchFormProps {
  /** A search is being started, or one is still running. */
  busy: boolean;
  /** Answers whether the search was started; only then is the form emptied. */
  onSubmit: (brief: string) => Promise<boolean>;
}
