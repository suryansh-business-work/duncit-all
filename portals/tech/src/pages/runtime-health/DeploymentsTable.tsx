import { useMemo } from 'react';
import { Chip, Link, Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import RuntimeTable, { renderTime } from './RuntimeTable';
import { deploymentStatusMeta, shortSha, type RuntimeDeployment } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

const getRowId = (row: RuntimeDeployment) => row.id;
const searchOf = (row: RuntimeDeployment) => `${row.release} ${row.services.join(' ')} ${row.status}`;
const renderStarted = (row: RuntimeDeployment) => renderTime(row.startedAt);
const servicesOf = (row: RuntimeDeployment) => row.services.join(', ');

const renderStatus = (t: Translate) => (row: RuntimeDeployment) => {
  const meta = deploymentStatusMeta(row.status);
  return <Chip size="small" color={meta.color} label={meta.key ? t(meta.key) : row.status} />;
};

const renderSmoke = (t: Translate) => (row: RuntimeDeployment) => {
  if (row.smokePassed === null) return <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.runtimeHealth.smokeNotRun')}</Typography>;
  return (
    <Typography variant="body2" title={row.smokeSummary ?? ''} sx={{ color: row.smokePassed ? 'success.main' : 'error.main' }}>
      {row.smokePassed ? t('tech.runtimeHealth.smokePassed') : t('tech.runtimeHealth.smokeFailed')}
    </Typography>
  );
};

const renderRelease = (row: RuntimeDeployment) =>
  row.runUrl ? (
    <Link href={row.runUrl} target="_blank" rel="noopener noreferrer" variant="body2" onClick={(event) => event.stopPropagation()}>
      {shortSha(row.release)}
    </Link>
  ) : (
    <Typography variant="body2">{shortSha(row.release)}</Typography>
  );

/** The deploy ledger: every deploy here, its runtime smoke verdict and whether it rolled back. */
export default function DeploymentsTable({ rows, version }: Readonly<{ rows: RuntimeDeployment[]; version: string }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<RuntimeDeployment>[]>(
    () => [
      { field: 'startedAt', headerName: t('tech.runtimeHealth.colStarted'), width: 180, type: 'date', cellRenderer: renderStarted },
      { field: 'status', headerName: t('tech.runtimeHealth.colStatus'), width: 140, type: 'text', cellRenderer: renderStatus(t) },
      { field: 'release', headerName: t('tech.runtimeHealth.colRelease'), width: 130, type: 'text', cellRenderer: renderRelease },
      { field: 'smokePassed', headerName: t('tech.runtimeHealth.colSmoke'), width: 150, type: 'text', cellRenderer: renderSmoke(t) },
      { field: 'services', headerName: t('tech.runtimeHealth.colServices'), flex: 1, minWidth: 220, type: 'text', valueGetter: servicesOf },
    ],
    [t],
  );
  return (
    <RuntimeTable
      tableId="tech-runtime-deployments"
      title={t('tech.runtimeHealth.deploymentsTitle')}
      subtitle={t('tech.runtimeHealth.deploymentsSubtitle')}
      emptyText={t('tech.runtimeHealth.noDeploys')}
      rows={rows}
      columns={columns}
      getRowId={getRowId}
      searchOf={searchOf}
      version={version}
    />
  );
}
