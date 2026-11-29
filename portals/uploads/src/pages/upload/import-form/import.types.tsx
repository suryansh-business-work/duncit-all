import { z } from 'zod';
import { isWebUrl } from '@duncit/forms/schemas';
import type { Translate } from '../../../lib/labels';

/** The bounds the server holds an import to. */
export const IMPORT_LIMITS = { urlMax: 2048, fileNameMax: 200 } as const;

/**
 * A link the server will fetch: a parsable web address (@duncit/forms'
 * `isWebUrl`, which never lets `javascript:` through) over https only — the
 * server refuses plain http, so the form says so first.
 */
export function isHttpsUrl(value: string): boolean {
  return isWebUrl(value) && new URL(value).protocol === 'https:';
}

/** The Import from URL rules — the server's, so a link it would refuse is caught here first. */
export const makeImportSchema = (t: Translate) =>
  z.object({
    url: z
      .string()
      .trim()
      .min(1, t('uploads.import.urlRequired'))
      .max(IMPORT_LIMITS.urlMax, t('uploads.import.urlTooLong', { vars: { max: IMPORT_LIMITS.urlMax } }))
      // An empty link is "required" (above), never also "not https".
      .refine((value) => value === '' || isHttpsUrl(value), t('uploads.import.urlInvalid')),
    file_name: z
      .string()
      .trim()
      .max(IMPORT_LIMITS.fileNameMax, t('uploads.import.fileNameTooLong', { vars: { max: IMPORT_LIMITS.fileNameMax } })),
  });

export type ImportFormValues = z.input<ReturnType<typeof makeImportSchema>>;
export type ImportFormOutput = z.output<ReturnType<typeof makeImportSchema>>;

export const importFormDefaults: ImportFormValues = { url: '', file_name: '' };

/** The checked form as the mutation takes it: a blank name lets the server name the file from the link. */
export function toImportInput(values: ImportFormOutput, folder: string) {
  return { url: values.url, folder, file_name: values.file_name || null };
}
