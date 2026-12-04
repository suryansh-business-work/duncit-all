import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { ClickstreamConfigVersion } from '@duncit/gql-types';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { CLICKSTREAM_CONFIG_VERSIONS, ROLLBACK_CLICKSTREAM_CONFIG } from './queries';
import { useConfigChange } from './useConfigChange';
import { run } from '../common/run';

const searchOf = (row: ClickstreamConfigVersion) => `${row.version} ${row.action} ${row.reason} ${row.summary} ${row.changed_by_name}`;

interface Props {
  currentVersion: number;
  canManage: boolean;
}

/** Configuration History: every saved version, who saved it and why — and going back to one. */
export default function HistoryTab({ currentVersion, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_CONFIG_VERSIONS, { variables: { limit: 100 } });
  const { run: rollback } = useConfigChange(ROLLBACK_CLICKSTREAM_CONFIG, 'rollbackClickstreamConfig');
  const { ask, dialog } = useReasonPrompt();
  const versions = data?.listClickstreamConfigVersions;
  const columns = useMemo<Array<DuncitColumn<ClickstreamConfigVersion>>>(() => {
    const base: Array<DuncitColumn<ClickstreamConfigVersion>> = [
      { field: 'version', headerName: t('analytics.clickstream.history.version'), type: 'number', width: 100 },
      dateColumn<ClickstreamConfigVersion>({ field: 'created_at', headerName: t('analytics.clickstream.col.when'), hide: false, width: 180, formatDate: formatDateTime }),
      { field: 'action', headerName: t('analytics.clickstream.delete.action'), type: 'text', width: 170 },
      { field: 'summary', headerName: t('analytics.clickstream.history.summary'), type: 'text', flex: 1, minWidth: 220 },
      { field: 'reason', headerName: t('analytics.clickstream.reason.label'), type: 'text', flex: 1, minWidth: 180 },
      { field: 'changed_by_name', headerName: t('analytics.clickstream.history.by'), type: 'text', width: 160 },
    ];
    if (!canManage) return base;
    return [
      ...base,
      {
        field: 'rollback',
        headerName: t('analytics.clickstream.history.rollback'),
        type: 'actions',
        width: 140,
        cellRenderer: (row) =>
          row.version === currentVersion ? null : (
            <DuncitButton
              size="small"
              onClick={() =>
                ask({
                  title: t('analytics.clickstream.history.rollbackTitle', { vars: { version: row.version } }),
                  confirmLabel: t('analytics.clickstream.history.rollback'),
                  onReason: async (reason) => {
                    const ok = await rollback({ version: row.version, reason });
                    if (ok) await refetch();
                    return ok;
                  },
                })
              }
              data-testid={`clickstream-rollback-${row.version}`}
            >
              {t('analytics.clickstream.history.rollback')}
            </DuncitButton>
          ),
      },
    ];
  }, [t, formatDateTime, canManage, currentVersion, ask, rollback, refetch]);
  return (
    <QueryState loading={loading && !versions} error={error} onRetry={() => run(refetch(), 'HistoryTab')} testId="clickstream-history">
      <RowsTable tableId="clickstream-config-history" rows={versions ?? []} columns={columns} getRowId={(row) => String(row.version)} searchOf={searchOf} ariaLabel={t('analytics.clickstream.configuration.tabHistory')} defaultSort={{ field: 'version', dir: 'desc' }} />
      {dialog}
    </QueryState>
  );
}
