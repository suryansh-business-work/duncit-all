import type { ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notify, notifySuccess } from '@duncit/dialogs';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { downloadTextFile } from '@duncit/utils';
import { CLICKSTREAM_EXPORT } from '../activity/queries';
import { asCount, fileStamp } from './format';
import { failLoudly } from './notify';
import { useReasonPrompt } from './useReasonPrompt';

export type ExportFormat = 'CSV' | 'JSON';

const MIME: Record<ExportFormat, string> = { CSV: 'text/csv', JSON: 'application/json' };

/** The server's ceiling on one export. */
export const MAX_EXPORT_ROWS = 10_000;

/**
 * Events as a CSV or JSON file. The export is audited, so it asks why first;
 * a file the server cut off says it was cut off.
 */
export function useClickstreamExport(): { start: (filter: ClickstreamFilterInput, format: ExportFormat, limit?: number) => void; dialog: ReactNode } {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { ask, dialog } = useReasonPrompt();
  const start = (filter: ClickstreamFilterInput, format: ExportFormat, limit = MAX_EXPORT_ROWS) =>
    ask({
      title: t('analytics.clickstream.export.reasonTitle'),
      description: t('analytics.clickstream.export.reasonBody'),
      confirmLabel: t('analytics.clickstream.export.download'),
      onReason: async (reason) => {
        const { data } = await client
          .query({ query: CLICKSTREAM_EXPORT, variables: { filter, format, limit, reason }, fetchPolicy: 'network-only' })
          .catch(failLoudly(t));
        const file = data?.exportClickstreamData;
        if (!file) return;
        downloadTextFile(file.content, `clickstream-events-${fileStamp()}.${format.toLowerCase()}`, MIME[format]);
        const rows = asCount(file.rows);
        if (file.truncated) notify(t('analytics.clickstream.export.truncated', { vars: { rows } }));
        else notifySuccess(t('analytics.clickstream.export.done', { vars: { rows } }));
      },
    });
  return { start, dialog };
}
