import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { MANUAL_LIMITS } from '../../shared/vocabulary';

/** The files uploaded to a case: pictures and videos, as the links the media store gave back. */
export const caseAttachmentsSchema = (t: Translate) =>
  z.object({
    attachments: z
      .array(z.string())
      .max(
        MANUAL_LIMITS.attachmentsMax,
        t('testsManual.validation.attachmentsTooMany', { vars: { max: MANUAL_LIMITS.attachmentsMax } })
      ),
  });

export type CaseAttachmentsValues = z.infer<ReturnType<typeof caseAttachmentsSchema>>;
