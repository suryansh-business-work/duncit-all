import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { DM_MAX_LENGTH } from '../../../inbox-page/copy';
import { messageLength } from '../../../inbox-page/new-message-form';
import { readBlanks } from '../../blanks-form/blanks';
import type { SocialFollowerBulkPreview } from '../queries';

export interface BulkMessageValues {
  text: string;
}

/** The shortest of the networks' limits, so one message fits every one of them. */
export const BULK_MAX_LENGTH = Math.min(...Object.values(DM_MAX_LENGTH));
/** The one blank that fills itself in. */
const NAME = '{name}';

const firstBlank = (text: string): string | undefined => readBlanks(text).blanks.find(({ token }) => token !== NAME)?.token;

/** Words that fit every network, with nothing left blank but {name}. The server checks the same for each person. */
export const bulkMessageSchema = (t: Translate) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(1, t('marketing.followers.wordsRequired'))
      .refine((text) => messageLength(text) <= BULK_MAX_LENGTH, t('marketing.followers.wordsTooLong', { vars: { max: BULK_MAX_LENGTH } }))
      .superRefine((text, ctx) => {
        const blank = firstBlank(text);
        if (blank) ctx.addIssue({ code: 'custom', message: t('marketing.followers.bulkBlanks', { vars: { blank } }) });
      }),
  });

export interface BulkMessageFormProps {
  preview: SocialFollowerBulkPreview;
  busy: boolean;
  serverError: string | null;
  onSubmit: (values: BulkMessageValues) => Promise<void>;
  onCancel: () => void;
}
