import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Tooltip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, dateColumn, DuncitTable, type DuncitColumn } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../../app-builds/queries';
import { DISTRIBUTION_KEY, RELEASE_STATE_COLOR, RELEASE_STATE_KEY, targetKey } from '../labels';
import { MOBILE_RELEASE_HISTORY, type MobileApp, type MobileReleaseEntry } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

const getId = (row: MobileReleaseEntry) => row.id;
const searchOf = (row: MobileReleaseEntry) =>
  [row.version, row.build_no, row.build_number, row.target, row.state, row.by, row.error, row.release_notes].join(' ');

function makeColumns(t: Translate, isPrivate: boolean): DuncitColumn<MobileReleaseEntry>[] {
  return [
    dateColumn<MobileReleaseEntry>({ field: 'started_at', headerName: t('techMobile.colSubmitted'), width: 165, hide: false }),
    { field: 'version', headerName: t('tech.appBuilds.colVersion'), width: 110, type: 'text', valueGetter: (row) => row.version },
    { field: 'build_number', headerName: t('tech.appBuilds.releaseColBuild'), width: 110, type: 'text', valueGetter: (row) => row.build_number || '—' },
    {
      field: 'target',
      headerName: t('techMobile.colChannel'),
      minWidth: 180,
      type: 'text',
      valueGetter: (row) => (row.rollout_pct ? `${t(targetKey(row.target, isPrivate))} · ${row.rollout_pct}%` : t(targetKey(row.target, isPrivate))),
    },
    {
      field: 'state',
      headerName: t('tech.appBuilds.colStatus'),
      width: 170,
      type: 'text',
      cellRenderer: (row) => (
        <Tooltip title={row.error}>
          <Chip size="small" color={RELEASE_STATE_COLOR[row.state]} label={t(RELEASE_STATE_KEY[row.state])} />
        </Tooltip>
      ),
      valueGetter: (row) => t(RELEASE_STATE_KEY[row.state]),
    },
    {
      field: 'distribution',
      headerName: t('techMobile.factDistribution'),
      minWidth: 170,
      type: 'text',
      valueGetter: (row) => (row.distribution ? t(DISTRIBUTION_KEY[row.distribution]) : '—'),
    },
    {
      field: 'organizations',
      headerName: t('techMobile.factOrganizations'),
      minWidth: 160,
      type: 'text',
      hide: !isPrivate,
      valueGetter: (row) => row.organizations.join(', ') || '—',
    },
    { field: 'release_notes', headerName: t('techMobile.factNotes'), minWidth: 200, flex: 1, type: 'text', valueGetter: (row) => row.release_notes || '—' },
    { field: 'provider_id', headerName: t('techMobile.colProviderId'), width: 150, type: 'text', valueGetter: (row) => row.provider_id || '—' },
    { field: 'by', headerName: t('techMobile.colSubmittedBy'), minWidth: 180, type: 'text', valueGetter: (row) => row.by || '—' },
    { field: 'build_no', headerName: t('tech.appBuilds.releaseColBuildRow'), width: 150, type: 'text', valueGetter: (row) => row.build_no },
    { field: 'error', headerName: t('techMobile.colError'), minWidth: 220, type: 'text', valueGetter: (row) => row.error || '—' },
    dateColumn<MobileReleaseEntry>({ field: 'finished_at', headerName: t('techMobile.colFinished'), width: 165 }),
  ];
}

/** Every push this server made of one application to one store, newest first. */
export default function ReleaseHistory({ app, platform }: Readonly<{ app: MobileApp; platform: AppBuildPlatform }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery(MOBILE_RELEASE_HISTORY, {
    variables: { app: app.app, platform },
    fetchPolicy: 'cache-and-network',
  });
  const isPrivate = app.audience === 'ORGANIZATION';
  const rows = data?.mobileReleaseHistory;
  const columns = useMemo(() => makeColumns(t, isPrivate), [t, isPrivate]);
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], searchOf, columns), [rows, columns]);
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  return (
    <DuncitTable<MobileReleaseEntry>
      tableId={`tech-mobile-history-${app.slug}-${platform.toLowerCase()}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getId}
      emptyText={t('techMobile.historyEmpty')}
      defaultSort={{ field: 'started_at', dir: 'desc' }}
      ariaLabel={t('techMobile.historyTitle')}
    />
  );
}
