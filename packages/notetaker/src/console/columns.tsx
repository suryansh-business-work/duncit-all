import type { NotetakerNotesStatus, NotetakerStatus } from '@duncit/gql-types';
import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '../i18n';
import { durationText, NOTES_STATUS_COLORS, STATUS_COLORS } from '../meeting';
import type { NotetakerMeetingRow } from '../operations';

const STATUSES: NotetakerStatus[] = ['SCHEDULED', 'QUEUED', 'JOINING', 'WAITING_ADMISSION', 'RECORDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'];
const NOTES_STATUSES: NotetakerNotesStatus[] = ['NONE', 'GENERATING', 'READY', 'FAILED'];
const DASH = '—';

/** When the meeting is: when the bot started, else when it is due. */
const whenOf = (row: NotetakerMeetingRow): string => {
  const at = row.started_at ?? row.scheduled_at;
  return at ? formatDateTime(at) : DASH;
};

/** The columns of every meeting list: the console's tabs and a lead's Meetings tab. */
export function meetingColumns(t: Translate): DuncitColumn<NotetakerMeetingRow>[] {
  return [
    { field: 'title', headerName: t('notetaker.col.title'), flex: 1, minWidth: 220, type: 'text' },
    {
      field: 'status',
      headerName: t('notetaker.col.status'),
      width: 190,
      type: 'enum',
      options: STATUSES.map((value) => ({ value, label: t(`notetaker.status.${value}`) })),
      valueGetter: (row) => t(`notetaker.status.${row.status}`),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={STATUS_COLORS} label={t(`notetaker.status.${row.status}`)} />,
    },
    { field: 'scheduled_at', headerName: t('notetaker.col.when'), width: 180, type: 'date', valueGetter: whenOf },
    { field: 'duration_seconds', headerName: t('notetaker.col.duration'), width: 120, type: 'number', valueGetter: (row) => durationText(row.duration_seconds) ?? DASH },
    { field: 'participants', headerName: t('notetaker.col.participants'), width: 110, type: 'number', sortable: false, valueGetter: (row) => row.participants ?? DASH },
    { field: 'owner_name', headerName: t('notetaker.col.owner'), width: 170, type: 'text', sortable: false },
    { field: 'link.label', headerName: t('notetaker.col.link'), width: 190, type: 'text', sortable: false, valueGetter: (row) => row.link?.label || DASH },
    {
      field: 'notes_status',
      headerName: t('notetaker.col.notes'),
      width: 150,
      type: 'enum',
      sortable: false,
      options: NOTES_STATUSES.map((value) => ({ value, label: t(`notetaker.notesStatus.${value}`) })),
      valueGetter: (row) => t(`notetaker.notesStatus.${row.notes_status}`),
      cellRenderer: (row) => <StatusChip status={row.notes_status} colorMap={NOTES_STATUS_COLORS} variant="outlined" label={t(`notetaker.notesStatus.${row.notes_status}`)} />,
    },
  ];
}
