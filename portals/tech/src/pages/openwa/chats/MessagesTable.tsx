import { useMemo } from 'react';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { clientTableFetch, DuncitTable, type DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/utils';
import type { MessageRow } from '../queries';
import { directionLabel, type Translate } from '../shared';

const searchOf = (row: MessageRow) => [row.text, row.sender_name, row.sender_phone, row.sender_id, row.quoted_text, row.type].filter(Boolean).join(' ');
const rowId = (row: MessageRow) => row.id;

function mediaOf(row: MessageRow, t: Translate): string {
  if (!row.has_media) return '';
  const parts = [row.media_file_name, row.media_mime_type, row.media_size_bytes == null ? null : formatBytes(row.media_size_bytes)].filter(Boolean);
  return parts.length ? parts.join(' · ') : t('openwa.chats.mediaAttached');
}

function textOf(row: MessageRow, t: Translate): string {
  return row.forwarded ? t('openwa.chats.forwarded', { vars: { text: row.text } }) : row.text;
}

/** The messages read, newest as the server ordered them. */
export default function MessagesTable({ messages }: Readonly<{ messages: readonly MessageRow[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo<DuncitColumn<MessageRow>[]>(
    () => [
      { field: 'timestamp', headerName: t('openwa.chats.colTime'), type: 'date', width: 180, valueGetter: (row) => (row.timestamp ? formatDateTime(row.timestamp) : '') },
      { field: 'direction', headerName: t('openwa.chats.colDirection'), type: 'enum', width: 120, options: [{ value: 'IN', label: directionLabel('IN', t) }, { value: 'OUT', label: directionLabel('OUT', t) }], valueGetter: (row) => directionLabel(row.direction, t) },
      { field: 'sender_name', headerName: t('openwa.chats.colSender'), type: 'text', width: 200, valueGetter: (row) => [row.sender_name, row.sender_phone ?? row.sender_id].filter(Boolean).join(' · ') },
      { field: 'type', headerName: t('openwa.chats.colType'), type: 'text', width: 110, valueGetter: (row) => row.type },
      { field: 'text', headerName: t('openwa.chats.colText'), type: 'text', flex: 2, minWidth: 260, sortable: false, valueGetter: (row) => textOf(row, t) },
      { field: 'quoted_text', headerName: t('openwa.chats.colQuoted'), type: 'text', flex: 1, minWidth: 180, sortable: false, valueGetter: (row) => row.quoted_text ?? row.quoted_id ?? '' },
      { field: 'mentions', headerName: t('openwa.chats.colMentions'), type: 'text', width: 180, sortable: false, filterable: false, valueGetter: (row) => row.mentions.join(', ') },
      { field: 'reactions', headerName: t('openwa.chats.colReactions'), type: 'text', width: 180, sortable: false, filterable: false, valueGetter: (row) => row.reactions.map((reaction) => `${reaction.emoji} ${reaction.sender_id}`).join(', ') },
      { field: 'media_file_name', headerName: t('openwa.chats.colMedia'), type: 'text', width: 220, sortable: false, filterable: false, valueGetter: (row) => mediaOf(row, t) },
      { field: 'delivery_status', headerName: t('openwa.chats.colDelivery'), type: 'text', width: 130, valueGetter: (row) => row.delivery_status ?? '' },
    ],
    [t, formatDateTime]
  );
  const fetchRows = useMemo(() => clientTableFetch(messages, searchOf, columns), [messages, columns]);
  return (
    <DuncitTable<MessageRow>
      ariaLabel={t('openwa.chats.messages')}
      tableId="tech-openwa-messages"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('openwa.chats.noMessages')}
      searchPlaceholder={t('openwa.chats.searchMessages')}
      defaultSort={{ field: 'timestamp', dir: 'desc' }}
    />
  );
}
