import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { AUDIENCES, MODES, STATUSES, audienceLabel, modeLabel, optionsOf, statusLabel } from '../labels';
import type { DashboardData } from '../queries';

type TopSurvey = DashboardData['top_surveys'][number];

const getRowId = (row: TopSurvey) => row.id;

/** The surveys with the most completions in the period; a row opens that survey's insights. */
export default function TopSurveysTable({ rows }: Readonly<{ rows: TopSurvey[] }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const columns = useMemo<DuncitColumn<TopSurvey>[]>(
    () => [
      { field: 'title', headerName: t('shell.common.title'), type: 'text', flex: 2, minWidth: 200 },
      { field: 'audience', headerName: t('externalSurveys.list.audience'), type: 'enum', options: optionsOf(AUDIENCES, audienceLabel, t), minWidth: 140, valueGetter: (row) => audienceLabel(t, row.audience) },
      { field: 'mode', headerName: t('externalSurveys.list.mode'), type: 'enum', options: optionsOf(MODES, modeLabel, t), minWidth: 130, valueGetter: (row) => modeLabel(t, row.mode) },
      { field: 'status', headerName: t('shell.common.status'), type: 'enum', options: optionsOf(STATUSES, statusLabel, t), width: 120, valueGetter: (row) => statusLabel(t, row.status) },
      { field: 'views', headerName: t('externalSurveys.list.views'), type: 'number', width: 100 },
      { field: 'completions', headerName: t('externalSurveys.dashboard.completions'), type: 'number', width: 130 },
    ],
    [t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => row.title, columns), [rows, columns]);

  return (
    <DuncitTable<TopSurvey>
      tableId="onboarding-survey-dashboard-top"
      ariaLabel={t('externalSurveys.dashboard.topTitle')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={(row) => navigate(`/surveys/external/${row.id}/insights`)}
      emptyText={t('externalSurveys.dashboard.noTop')}
      defaultSort={{ field: 'completions', dir: 'desc' }}
      defaultPageSize={10}
    />
  );
}
