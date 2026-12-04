import { z } from 'zod';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { MAX_EXPORT_ROWS } from '../../common/useClickstreamExport';
import { splitList } from '../delete-scope/delete-scope.types';

export interface ExportMessages {
  limitRange: string;
}

export const exportSchema = (messages: ExportMessages) =>
  z.object({
    format: z.enum(['CSV', 'JSON']),
    limit: z.number({ error: messages.limitRange }).int(messages.limitRange).min(1, messages.limitRange).max(MAX_EXPORT_ROWS, messages.limitRange),
    category: z.string(),
    screen_name: z.string().trim(),
    event_names: z.string(),
  });

export type ExportValues = z.infer<ReturnType<typeof exportSchema>>;

export const EMPTY_EXPORT: ExportValues = { format: 'CSV', limit: MAX_EXPORT_ROWS, category: '', screen_name: '', event_names: '' };

/** The page's period and platform, narrowed by the form's filters. */
export function toExportFilter(base: ClickstreamFilterInput, values: ExportValues): ClickstreamFilterInput {
  const events = splitList(values.event_names);
  return {
    ...base,
    ...(values.category ? { category: values.category } : {}),
    ...(values.screen_name ? { screen_name: values.screen_name } : {}),
    ...(events.length > 0 ? { event_names: events } : {}),
  };
}
