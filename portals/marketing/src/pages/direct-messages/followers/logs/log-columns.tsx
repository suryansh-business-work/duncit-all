import { Stack, Tooltip, Typography } from '@mui/material';
import StopCircleIcon from '@mui/icons-material/StopCircleOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { EM_DASH, actionsColumn, dateColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { networkColumn } from '../../../inbox-page/inboxColumnKit';
import { ClampedText } from '../../../social-accounts-page/SocialCells';
import {
  LOG_REASONS,
  MESSAGE_STATUS_COLORS,
  MESSAGE_STATUS_LABEL,
  READ_STATUS_COLORS,
  READ_STATUS_LABEL,
  REASON_LABEL,
  SOURCE_LABEL,
  WAY_LABEL,
  nameOf,
  optionsOf,
} from '../copy';
import { PersonCell } from '../list/FollowerCells';
import type {
  SocialFollowerAccount,
  SocialFollowerMessage,
  SocialFollowerMessageStatus,
  SocialFollowerMessageWay,
  SocialFollowerRead,
  SocialFollowerReadStatus,
  SocialFollowerSource,
} from '../queries';

const MESSAGE_STATUSES: readonly SocialFollowerMessageStatus[] = ['QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'];
const WAYS: readonly SocialFollowerMessageWay[] = ['DIRECT', 'BULK', 'BY_HAND'];
const READ_STATUSES: readonly SocialFollowerReadStatus[] = ['RUNNING', 'DONE', 'PARTIAL', 'FAILED'];
const SOURCES: readonly SocialFollowerSource[] = ['NETWORK', 'CHAT', 'FILE'];

interface LogArgs {
  accounts: readonly SocialFollowerAccount[];
  /** A moment, in the admin's own format; a log is read by the minute. */
  formatDateTime: (value: Date | string) => string;
}

/** The account a row is about, by the name it had then: a row outlives its account. */
function accountColumn<T extends { account_name: string }>(accounts: readonly SocialFollowerAccount[], t: Translate): DuncitColumn<T> {
  return {
    field: 'account_id',
    headerName: t('marketing.followers.colAccount'),
    type: 'enum',
    minWidth: 160,
    sortable: false,
    options: accounts.map((account) => ({ value: account.id, label: account.name })),
    valueGetter: (row) => row.account_name || EM_DASH,
  };
}

/** Why a message did not go: the reason, and the network's own words when it gave any. */
function WhyCell({ row, t }: Readonly<{ row: SocialFollowerMessage; t: Translate }>) {
  if (!row.reason) return <Typography variant="body2">{EM_DASH}</Typography>;
  return <ClampedText text={t(REASON_LABEL[row.reason])} secondary={row.error || null} />;
}

/** The message log's columns; `onStop` takes back what of a send has not gone. */
export function getMessageColumns({ accounts, formatDateTime, onStop }: LogArgs & { onStop: (batchId: string) => void }, t: Translate): DuncitColumn<SocialFollowerMessage>[] {
  const at = (field: 'created_at' | 'finished_at' | 'due_at', header: string, hide = false) =>
    dateColumn<SocialFollowerMessage>({ field, headerName: t(header), hide, width: 170, formatDate: formatDateTime });
  return [
    {
      field: 'name',
      headerName: t('marketing.followers.colFollower'),
      type: 'text',
      minWidth: 180,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <PersonCell person={row} />,
      valueGetter: (row) => nameOf(row, t),
    },
    networkColumn<SocialFollowerMessage>(t),
    accountColumn<SocialFollowerMessage>(accounts, t),
    {
      field: 'text',
      headerName: t('marketing.followers.colMessage'),
      type: 'text',
      flex: 1,
      minWidth: 220,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <ClampedText text={row.text} />,
    },
    {
      field: 'status',
      headerName: t('marketing.followers.colStatus'),
      type: 'enum',
      width: 130,
      sortable: false,
      options: optionsOf(MESSAGE_STATUSES, MESSAGE_STATUS_LABEL, t),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={MESSAGE_STATUS_COLORS} label={t(MESSAGE_STATUS_LABEL[row.status])} />,
      valueGetter: (row) => t(MESSAGE_STATUS_LABEL[row.status]),
    },
    {
      field: 'reason',
      headerName: t('marketing.followers.colWhy'),
      type: 'enum',
      minWidth: 220,
      sortable: false,
      options: optionsOf(LOG_REASONS, REASON_LABEL, t),
      cellRenderer: (row) => <WhyCell row={row} t={t} />,
      valueGetter: (row) => [row.reason ? t(REASON_LABEL[row.reason]) : '', row.error].filter(Boolean).join(': '),
    },
    {
      field: 'way',
      headerName: t('marketing.followers.colWay'),
      type: 'enum',
      width: 130,
      sortable: false,
      options: optionsOf(WAYS, WAY_LABEL, t),
      valueGetter: (row) => t(WAY_LABEL[row.way]),
    },
    { field: 'by_name', headerName: t('marketing.followers.colBy'), type: 'text', minWidth: 140, sortable: false, filterable: false },
    at('created_at', 'marketing.followers.colCreated'),
    at('due_at', 'marketing.followers.colDue', true),
    at('finished_at', 'marketing.followers.colFinished'),
    actionsColumn<SocialFollowerMessage>({
      width: 90,
      renderExtra: (row) => {
        const { batch_id: batch } = row;
        if (!batch || row.status !== 'QUEUED') return null;
        return (
          <Tooltip title={t('marketing.followers.stopSend')}>
            <DuncitIconButton size="small" color="error" onClick={() => onStop(batch)} data-testid={`follower-stop-${row.id}`}>
              <StopCircleIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        );
      },
    }),
  ];
}

const COUNTS = [
  { field: 'found', header: 'marketing.followers.colFound', sortable: true },
  { field: 'added', header: 'marketing.followers.colAdded', sortable: true },
  { field: 'returned', header: 'marketing.followers.colReturned', sortable: false },
  { field: 'left', header: 'marketing.followers.colLeft', sortable: true },
  { field: 'skipped', header: 'marketing.followers.colSkipped', sortable: false },
] as const;

/** The list updates' columns: which list, how it ended, what changed on it, and who asked. */
export function getReadColumns({ accounts, formatDateTime, formatNumber }: LogArgs & { formatNumber: (value: number) => string }, t: Translate): DuncitColumn<SocialFollowerRead>[] {
  const at = (field: 'started_at' | 'finished_at', header: string) =>
    dateColumn<SocialFollowerRead>({ field, headerName: t(header), hide: false, width: 170, filterable: field === 'started_at', sortable: field === 'started_at', formatDate: formatDateTime });
  return [
    at('started_at', 'marketing.followers.colStarted'),
    networkColumn<SocialFollowerRead>(t),
    accountColumn<SocialFollowerRead>(accounts, t),
    {
      field: 'source',
      headerName: t('marketing.followers.colSource'),
      type: 'enum',
      width: 140,
      sortable: false,
      options: optionsOf(SOURCES, SOURCE_LABEL, t),
      cellRenderer: (row) => (
        <Stack sx={{ justifyContent: 'center', height: '100%', minWidth: 0 }}>
          <ClampedText text={t(SOURCE_LABEL[row.source])} secondary={row.file_name || null} />
        </Stack>
      ),
      valueGetter: (row) => [t(SOURCE_LABEL[row.source]), row.file_name].filter(Boolean).join(': '),
    },
    {
      field: 'status',
      headerName: t('marketing.followers.colStatus'),
      type: 'enum',
      width: 150,
      sortable: false,
      options: optionsOf(READ_STATUSES, READ_STATUS_LABEL, t),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={READ_STATUS_COLORS} label={t(READ_STATUS_LABEL[row.status])} />,
      valueGetter: (row) => t(READ_STATUS_LABEL[row.status]),
    },
    ...COUNTS.map(
      ({ field, header, sortable }): DuncitColumn<SocialFollowerRead> => ({
        field,
        headerName: t(header),
        type: 'number',
        width: 110,
        sortable,
        filterable: false,
        valueGetter: (row) => formatNumber(row[field]),
      })
    ),
    { field: 'error', headerName: t('marketing.followers.colError'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, cellRenderer: (row) => <ClampedText text={row.error || null} /> },
    { field: 'by_name', headerName: t('marketing.followers.colBy'), type: 'text', minWidth: 140, sortable: false, filterable: false, valueGetter: (row) => row.by_name ?? t('marketing.followers.bySchedule') },
    at('finished_at', 'marketing.followers.colEnded'),
  ];
}
