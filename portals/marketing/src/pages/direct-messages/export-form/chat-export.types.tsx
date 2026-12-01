import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { blankPeriod, checkPeriod, periodShape, type PeriodValues } from '../period';
import type { SocialChatExportFormat } from '../queries';

export interface ChatExportValues extends PeriodValues {
  format: SocialChatExportFormat;
}

export const EXPORT_FORMATS: readonly SocialChatExportFormat[] = ['CSV', 'JSON', 'TXT'];

export const FORMAT_LABEL: Record<SocialChatExportFormat, string> = {
  CSV: 'marketing.chats.formatCsv',
  JSON: 'marketing.chats.formatJson',
  TXT: 'marketing.chats.formatTxt',
};

export const blankExport = (): ChatExportValues => ({ ...blankPeriod(), period: 'LAST_30_DAYS', format: 'CSV' });

export const chatExportSchema = (t: Translate) =>
  z
    .object({ ...periodShape, format: z.enum(EXPORT_FORMATS as [SocialChatExportFormat, ...SocialChatExportFormat[]]) })
    .superRefine((values, ctx) => checkPeriod(values, ctx, t));

export interface ChatExportFormProps {
  busy: boolean;
  /** The server's refusal (nothing to export), shown until the next try. */
  serverError: string | null;
  onSubmit: (values: ChatExportValues) => Promise<void>;
  onCancel: () => void;
}
