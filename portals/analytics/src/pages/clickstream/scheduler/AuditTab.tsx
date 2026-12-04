import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CodeBlock } from '@duncit/ui';
import { dateColumn, DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import DetailDrawer from '../../product/DetailDrawer';
import { pagedVariables } from '../common/paged';
import { CLICKSTREAM_AUDIT_LOGS, type ClickstreamAuditEntry } from './queries';

export type AuditCategory = 'CONFIG' | 'DATA_ACCESS' | 'DELETION';

const fixed = { sortable: false, filterable: false } as const;

/** Pretty JSON for reading; anything that is not JSON reads as itself. */
export function prettyJson(text: string | null | undefined): string {
  if (!text) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** One audit category's log, newest first; a row opens its scope and its before and after. */
export default function AuditTab({ category }: Readonly<{ category: AuditCategory }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const [open, setOpen] = useState<ClickstreamAuditEntry | null>(null);
  const fetchRows = useApolloTableFetch<ClickstreamAuditEntry>(client, CLICKSTREAM_AUDIT_LOGS, 'getClickstreamAuditLogs', { buildVariables: (q) => ({ ...pagedVariables(q), category }) }, [category]);
  const columns = useMemo<Array<DuncitColumn<ClickstreamAuditEntry>>>(
    () => [
      dateColumn<ClickstreamAuditEntry>({ field: 'created_at', headerName: t('analytics.clickstream.col.when'), hide: false, width: 180, formatDate: formatDateTime, ...fixed }),
      { field: 'action', headerName: t('analytics.clickstream.delete.action'), type: 'text', width: 200, ...fixed },
      { field: 'outcome', headerName: t('analytics.clickstream.audit.outcome'), type: 'text', width: 110, ...fixed },
      { field: 'actor_name', headerName: t('analytics.clickstream.audit.actor'), type: 'text', width: 170, ...fixed, cellRenderer: (row) => `${row.actor_name} · ${row.actor_kind}` },
      { field: 'reason', headerName: t('analytics.clickstream.reason.label'), type: 'text', flex: 1, minWidth: 180, ...fixed },
      { field: 'message', headerName: t('analytics.clickstream.audit.message'), type: 'text', flex: 1, minWidth: 200, ...fixed },
    ],
    [t, formatDateTime]
  );
  return (
    <>
      <DuncitTable
        tableId={`clickstream-audit-${category.toLowerCase()}`}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={(row) => row.id}
        onRowClick={setOpen}
        emptyText={t('analytics.clickstream.state.empty')}
        ariaLabel={t('analytics.clickstream.audit.title')}
      />
      <DetailDrawer open={open !== null} title={open?.action ?? ''} subtitle={open ? formatDateTime(open.created_at) : undefined} loading={false} onClose={() => setOpen(null)} testId="clickstream-audit-detail">
        {open && (
          <Stack spacing={1.5}>
            <CodeBlock code={prettyJson(open.scope_json)} />
            {open.before_json && <CodeBlock code={prettyJson(open.before_json)} />}
            {open.after_json && <CodeBlock code={prettyJson(open.after_json)} />}
          </Stack>
        )}
      </DetailDrawer>
    </>
  );
}
