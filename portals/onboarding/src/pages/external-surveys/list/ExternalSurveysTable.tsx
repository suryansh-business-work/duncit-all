import { useMemo, type MutableRefObject, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { DuncitTable, dateColumn, rowMenuColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { AUDIENCES, MODES, STATUSES, STATUS_COLOR, audienceLabel, modeLabel, optionsOf, statusLabel, type Translate } from '../labels';
import { EXTERNAL_SURVEYS_TABLE, type ExternalSurveyRow } from '../queries';
import { surveyRowMenu } from './surveyRowMenu';
import type { SurveyHandlers } from './useSurveyActions';

interface Props {
  actions: SurveyHandlers;
  refetchRef: MutableRefObject<(() => void) | null>;
  toolbarActions: ReactNode;
}

const getRowId = (row: ExternalSurveyRow) => row.id;

/** Built out here so the column holds a plain reference, not a component redefined each render (S6478). */
const renderStatus = (t: Translate) => (row: ExternalSurveyRow) => (
  <Chip size="small" variant="outlined" color={STATUS_COLOR[row.status]} label={statusLabel(t, row.status)} />
);

/** The server-side list of external surveys with each row's actions in a menu. */
export default function ExternalSurveysTable({ actions, refetchRef, toolbarActions }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<ExternalSurveyRow>(client, EXTERNAL_SURVEYS_TABLE, 'externalSurveysTable');

  const columns = useMemo<DuncitColumn<ExternalSurveyRow>[]>(
    () => [
      { field: 'title', headerName: t('shell.common.title'), type: 'text', flex: 2, minWidth: 220 },
      {
        field: 'audience',
        headerName: t('externalSurveys.list.audience'),
        type: 'enum',
        options: optionsOf(AUDIENCES, audienceLabel, t),
        minWidth: 150,
        valueGetter: (row) => audienceLabel(t, row.audience),
      },
      {
        field: 'mode',
        headerName: t('externalSurveys.list.mode'),
        type: 'enum',
        options: optionsOf(MODES, modeLabel, t),
        minWidth: 140,
        valueGetter: (row) => modeLabel(t, row.mode),
      },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        type: 'enum',
        options: optionsOf(STATUSES, statusLabel, t),
        width: 130,
        cellRenderer: renderStatus(t),
        valueGetter: (row) => statusLabel(t, row.status),
      },
      { field: 'views', headerName: t('externalSurveys.list.views'), type: 'number', width: 100 },
      {
        field: 'question_count',
        headerName: t('externalSurveys.list.questions'),
        type: 'number',
        // Counted from the embedded question list at read time: nothing stored to order or match on.
        sortable: false,
        filterable: false,
        width: 110,
      },
      dateColumn<ExternalSurveyRow>({ field: 'updated_at', headerName: t('shell.common.updated'), hide: false, width: 170, filterable: false }),
      rowMenuColumn<ExternalSurveyRow>({
        headerName: t('shell.common.actions'),
        ariaLabel: (row) => t('externalSurveys.list.rowMenu', { vars: { title: row.title } }),
        items: (row) => surveyRowMenu(row, actions, t),
      }),
    ],
    [actions, t],
  );

  return (
    <DuncitTable<ExternalSurveyRow>
      tableId="onboarding-external-surveys"
      ariaLabel={t('externalSurveys.list.title')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={(row) => actions.open(row, 'edit')}
      toolbarActions={toolbarActions}
      emptyText={t('externalSurveys.list.empty')}
      defaultSort={{ field: 'updated_at', dir: 'desc' }}
      searchPlaceholder={t('externalSurveys.list.search')}
      refetchRef={refetchRef}
    />
  );
}
