import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Chip } from '@mui/material';
import type { SurveyLogChannel } from '@duncit/gql-types';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { AUDIENCES, LOG_EVENTS, LOG_SOURCES, audienceLabel, logEventLabel, logSourceLabel, optionsOf, type Translate } from '../labels';
import { SURVEY_LOGS_TABLE, type SurveyLogRow } from '../queries';

const getRowId = (row: SurveyLogRow) => row.id;
const renderEvent = (t: Translate) => (row: SurveyLogRow) => <Chip size="small" variant="outlined" label={logEventLabel(t, row.event)} />;
const respondent = (row: SurveyLogRow) => [row.respondent_name, row.respondent_email].filter(Boolean).join(' · ') || '—';

/** Where a log row leads: an external response opens in its survey's responses, an external survey in its builder. */
const targetOf = (row: SurveyLogRow): string | null => {
  if (row.channel !== 'EXTERNAL' || !row.survey_id) return null;
  if (row.response_id) return `/surveys/external/${row.survey_id}/responses?response=${row.response_id}`;
  return row.event === 'SURVEY_DELETED' ? null : `/surveys/external/${row.survey_id}/edit`;
};

/** Every event of one channel, newest first, filterable by event, source and audience. */
export default function SurveyLogsTable({ channel }: Readonly<{ channel: SurveyLogChannel }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const fetchRows = useApolloTableFetch<SurveyLogRow>(client, SURVEY_LOGS_TABLE, 'surveyLogsTable', { extraVariables: { channel } }, [channel]);

  const columns = useMemo<DuncitColumn<SurveyLogRow>[]>(() => {
    const K = 'externalSurveys.logs';
    return [
      dateColumn<SurveyLogRow>({ field: 'created_at', headerName: t(`${K}.when`), hide: false, width: 170 }),
      { field: 'event', headerName: t(`${K}.eventHeader`), type: 'enum', options: optionsOf(LOG_EVENTS, logEventLabel, t), minWidth: 170, cellRenderer: renderEvent(t), valueGetter: (row) => logEventLabel(t, row.event) },
      { field: 'source', headerName: t(`${K}.sourceHeader`), type: 'enum', options: optionsOf(LOG_SOURCES, logSourceLabel, t), minWidth: 140, valueGetter: (row) => logSourceLabel(t, row.source) },
      { field: 'survey_title', headerName: t('externalSurveys.common.survey'), type: 'text', flex: 1, minWidth: 200 },
      {
        field: 'audience',
        headerName: t('externalSurveys.list.audience'),
        type: 'enum',
        options: optionsOf(AUDIENCES, audienceLabel, t),
        minWidth: 140,
        valueGetter: (row) => (row.audience ? audienceLabel(t, row.audience) : '—'),
      },
      { field: 'respondent_email', headerName: t(`${K}.respondent`), type: 'text', minWidth: 220, valueGetter: respondent },
      { field: 'detail', headerName: t(`${K}.detail`), type: 'text', minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.detail ?? '—' },
    ];
  }, [t]);

  return (
    <DuncitTable<SurveyLogRow>
      tableId={`onboarding-survey-logs-${channel.toLowerCase()}`}
      ariaLabel={t(`externalSurveys.logs.channel.${channel}`)}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={(row) => {
        const target = targetOf(row);
        if (target) navigate(target);
      }}
      emptyText={t('externalSurveys.logs.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('externalSurveys.logs.search')}
    />
  );
}
