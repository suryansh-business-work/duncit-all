import { useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { NotetakerBucket, NotetakerSource } from '@duncit/gql-types';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '../i18n';
import { NOTETAKER_MEETINGS_TABLE, type NotetakerMeetingRow } from '../operations';
import { meetingColumns } from './columns';

export interface MeetingsTableProps {
  source: NotetakerSource;
  /** One tab of the console; left out = every meeting (a lead's Meetings tab). */
  bucket?: NotetakerBucket;
  /** Only the meetings about this record. */
  linkEntityId?: string;
  tableId: string;
  onOpen: (row: NotetakerMeetingRow) => void;
  refetchRef: MutableRefObject<(() => void) | null>;
}

const getRowId = (row: NotetakerMeetingRow) => row.id;

/** One list of meetings, paged, searched, sorted and filtered on the server. */
export default function MeetingsTable({ source, bucket, linkEntityId, tableId, onOpen, refetchRef }: Readonly<MeetingsTableProps>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const columns = useMemo(() => meetingColumns(t), [t]);
  const fetchRows = useApolloTableFetch<NotetakerMeetingRow>(
    client,
    NOTETAKER_MEETINGS_TABLE,
    'notetakerMeetingsTable',
    { extraVariables: { source, bucket: bucket ?? null, link_entity_id: linkEntityId ?? null } },
    [source, bucket, linkEntityId],
  );
  return (
    <DuncitTable<NotetakerMeetingRow>
      tableId={tableId}
      ariaLabel={t('notetaker.col.title')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      refetchRef={refetchRef}
      emptyText={t('notetaker.table.empty')}
      searchPlaceholder={t('notetaker.table.search')}
    />
  );
}
