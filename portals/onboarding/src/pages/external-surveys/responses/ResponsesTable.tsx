import { useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { RESPONSE_STATUSES, durationText, optionsOf, responseStatusLabel, type Translate } from '../labels';
import { EXTERNAL_SURVEY_RESPONSES_TABLE, type ExternalSurveyResponseRow } from '../queries';

interface Props {
  surveyId: string;
  refetchRef: MutableRefObject<(() => void) | null>;
  onOpen: (row: ExternalSurveyResponseRow) => void;
}

const getRowId = (row: ExternalSurveyResponseRow) => row.id;

/** Out here so each column holds a plain reference, not a component redefined each render (S6478). */
const renderStatus = (t: Translate) => (row: ExternalSurveyResponseRow) => (
  <Chip size="small" variant="outlined" color={row.status === 'COMPLETED' ? 'success' : 'default'} label={responseStatusLabel(t, row.status)} />
);
const renderVerified = (t: Translate) => (row: ExternalSurveyResponseRow) =>
  row.mode === 'AUTH' ? (
    <Chip size="small" color={row.email_verified ? 'success' : 'warning'} variant="outlined" label={row.email_verified ? t('externalSurveys.common.verified') : t('externalSurveys.common.notVerified')} />
  ) : (
    '—'
  );

/** Text columns the server does not order or match on: they are read off nested fields. */
const READ_ONLY = { sortable: false, filterable: false } as const;

/** One survey's responses, finished and in progress, newest first. */
export default function ResponsesTable({ surveyId, refetchRef, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<ExternalSurveyResponseRow>(
    client,
    EXTERNAL_SURVEY_RESPONSES_TABLE,
    'externalSurveyResponsesTable',
    { extraVariables: { survey_id: surveyId } },
    [surveyId],
  );

  const columns = useMemo<DuncitColumn<ExternalSurveyResponseRow>[]>(() => {
    const K = 'externalSurveys.responses';
    return [
      dateColumn<ExternalSurveyResponseRow>({ field: 'created_at', headerName: t(`${K}.started`), hide: false, width: 170 }),
      {
        field: 'status',
        headerName: t('shell.common.status'),
        type: 'enum',
        options: optionsOf(RESPONSE_STATUSES, responseStatusLabel, t),
        width: 130,
        cellRenderer: renderStatus(t),
        valueGetter: (row) => responseStatusLabel(t, row.status),
      },
      { field: 'progress', headerName: t(`${K}.progress`), type: 'number', width: 110, valueGetter: (row) => `${row.progress}%` },
      { field: 'name', headerName: t('shell.common.name'), type: 'text', minWidth: 150, ...READ_ONLY, valueGetter: (row) => row.name ?? '—' },
      { field: 'email', headerName: t('shell.common.email'), type: 'text', minWidth: 200, valueGetter: (row) => row.email ?? '—' },
      {
        field: 'email_verified',
        headerName: t('externalSurveys.common.verified'),
        type: 'boolean',
        width: 130,
        cellRenderer: renderVerified(t),
        valueGetter: (row) => (row.email_verified ? t('externalSurveys.common.yes') : t('externalSurveys.common.no')),
      },
      {
        field: 'matched_leads',
        headerName: t(`${K}.matchedLeads`),
        type: 'text',
        minWidth: 160,
        ...READ_ONLY,
        valueGetter: (row) => row.matched_leads.map((lead) => lead.name).join(', ') || '—',
      },
      { field: 'duration_seconds', headerName: t(`${K}.duration`), type: 'number', width: 120, valueGetter: (row) => durationText(t, row.duration_seconds) },
      dateColumn<ExternalSurveyResponseRow>({ field: 'completed_at', headerName: t('externalSurveys.common.completedAt'), hide: false, width: 170 }),
      { field: 'device', headerName: t(`${K}.device`), type: 'text', width: 110, ...READ_ONLY, valueGetter: (row) => row.tracking.device ?? '—' },
      { field: 'utm_source', headerName: t(`${K}.source`), type: 'text', width: 130, ...READ_ONLY, valueGetter: (row) => row.tracking.utm_source ?? '—' },
    ];
  }, [t]);

  return (
    <DuncitTable<ExternalSurveyResponseRow>
      tableId="onboarding-external-survey-responses"
      ariaLabel={t('externalSurveys.responses.title')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      emptyText={t('externalSurveys.responses.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('externalSurveys.responses.search')}
      refetchRef={refetchRef}
    />
  );
}
