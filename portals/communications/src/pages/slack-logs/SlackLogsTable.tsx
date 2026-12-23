import { useMemo } from 'react';
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ForumIcon from '@mui/icons-material/Forum';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { FINANCE_ALERT_EVENTS, ONBOARDING_ALERT_EVENTS, SUPPORT_ALERT_EVENTS, VENUES_ALERT_EVENTS, type SlackAlertLog } from '@duncit/slack';
import { useSlackAlertsTranslation } from '@duncit/slack/mui';

interface Props {
  fetchRows: TableFetch<SlackAlertLog>;
}

const getRowId = (row: SlackAlertLog) => row.id;

const STATUS_COLOR = { SENT: 'success', FAILED: 'error' } as const;

/** The record's portal page and the Slack post itself, each in a new tab. */
function LinksCell({ row, openRecord, openSlack }: Readonly<{ row: SlackAlertLog; openRecord: string; openSlack: string }>) {
  return (
    <Stack direction="row" spacing={0.5}>
      <Tooltip title={openRecord}>
        <IconButton size="small" component="a" href={row.link_url} target="_blank" rel="noopener noreferrer" aria-label={openRecord}>
          <OpenInNewIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {row.permalink && (
        <Tooltip title={openSlack}>
          <IconButton size="small" component="a" href={row.permalink} target="_blank" rel="noopener noreferrer" aria-label={openSlack}>
            <ForumIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Stack>
  );
}

/**
 * Communications › Slack › Logs. One row per alert, including the ones Slack
 * refused: those have no record anywhere else, and they are what "we never got
 * the SOS on Slack" turns out to be.
 */
export default function SlackLogsTable({ fetchRows }: Readonly<Props>) {
  const { t } = useSlackAlertsTranslation();
  const columns = useMemo<DuncitColumn<SlackAlertLog>[]>(() => {
    const events = [...SUPPORT_ALERT_EVENTS, ...FINANCE_ALERT_EVENTS, ...ONBOARDING_ALERT_EVENTS, ...VENUES_ALERT_EVENTS].map((value) => ({
      value,
      label: t(`slackAlerts.event.${value}.label`),
    }));
    const openRecord = t('slackAlerts.logs.openRecord');
    const openSlack = t('slackAlerts.logs.openSlack');
    return [
      dateColumn<SlackAlertLog>({ field: 'created_at', headerName: t('slackAlerts.logs.when'), width: 170 }),
      {
        field: 'portal',
        headerName: t('slackAlerts.logs.portal'),
        width: 115,
        type: 'enum',
        options: (['SUPPORT', 'FINANCE', 'ONBOARDING', 'VENUES'] as const).map((value) => ({ value, label: t(`slackAlerts.portal.${value}`) })),
        valueGetter: (row) => t(`slackAlerts.portal.${row.portal}`),
      },
      {
        field: 'event',
        headerName: t('slackAlerts.logs.event'),
        minWidth: 190,
        type: 'enum',
        options: events,
        valueGetter: (row) => t(`slackAlerts.event.${row.event}.label`),
      },
      {
        field: 'status',
        headerName: t('slackAlerts.logs.status'),
        width: 105,
        type: 'enum',
        options: (['SENT', 'FAILED'] as const).map((value) => ({ value, label: t(`slackAlerts.status.${value}`) })),
        cellRenderer: (row) => <Chip size="small" color={STATUS_COLOR[row.status]} label={t(`slackAlerts.status.${row.status}`)} />,
      },
      {
        field: 'channel_name',
        headerName: t('slackAlerts.logs.channel'),
        width: 150,
        type: 'text',
        valueGetter: (row) => (row.channel_name ? `#${row.channel_name}` : '—'),
      },
      { field: 'reference', headerName: t('slackAlerts.logs.reference'), width: 150, type: 'text' },
      {
        field: 'title',
        headerName: t('slackAlerts.logs.details'),
        flex: 1,
        minWidth: 240,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: (row) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap title={row.title}>
              {row.title}
            </Typography>
            <Typography variant="caption" noWrap title={row.summary} sx={{ color: 'text.secondary', display: 'block' }}>
              {row.summary || '—'}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'error',
        headerName: t('slackAlerts.logs.error'),
        minWidth: 180,
        type: 'text',
        sortable: false,
        valueGetter: (row) => row.error || '—',
      },
      {
        field: 'links',
        headerName: t('slackAlerts.logs.links'),
        width: 100,
        type: 'actions',
        cellRenderer: (row) => <LinksCell row={row} openRecord={openRecord} openSlack={openSlack} />,
      },
    ];
  }, [t]);

  return (
    <DuncitTable<SlackAlertLog>
      tableId="communications-slack-logs"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('slackAlerts.logs.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('slackAlerts.logs.search')}
    />
  );
}
