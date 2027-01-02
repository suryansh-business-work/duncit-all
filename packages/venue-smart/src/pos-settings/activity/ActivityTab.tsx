import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { venuePosEventActor, venuePosEventTitle } from '@duncit/utils';
import { useReread } from '../../common/host';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import { asShown } from '../../pos/shared/columns';
import LoadState from '../../pos/shared/LoadState';
import { showPaise } from '../../pos/shared/money';
import { POS_EVENTS, type PosEvent } from '../settings.documents';
import { useIsPhone } from '../../common/phone';
import { PhoneCard } from '../phone/phoneParts';
import { activityOnPhone } from '../phone/phoneRows';

interface Props {
  venueId: string;
  symbol: string;
}

/** The latest rows, as many as the app's Activity section reads. */
const EVENT_LIMIT = 100;
const getRowId = (row: PosEvent) => row.id;
const atTime = (date: Date) => formatDateTime(date);

/** Who did what at the counter, newest first: bills, payments, refunds, the till and its staff. */
export default function ActivityTab({ venueId, symbol }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const isPhone = useIsPhone();
  const { data, error, refetch } = useQuery(POS_EVENTS, { variables: { venue_id: venueId, limit: EVENT_LIMIT }, fetchPolicy: 'cache-and-network' });
  const rows = useMemo(() => data?.venuePosEvents ?? [], [data]);
  const allColumns = useMemo<DuncitColumn<PosEvent>[]>(
    () => [
      {
        field: 'what',
        headerName: t('venueSmartPos.activity.colWhat'),
        width: 320,
        type: 'text',
        ...asShown<PosEvent>((row) => venuePosEventTitle(t, row, (paise) => showPaise(paise, symbol))),
      },
      { field: 'who', headerName: t('venueSmartPos.activity.colWho'), width: 240, type: 'text', ...asShown<PosEvent>((row) => venuePosEventActor(t, row)) },
      dateColumn<PosEvent>({ field: 'created_at', headerName: t('venueSmartPos.activity.colWhen'), width: 180, hide: false, formatDate: atTime }),
    ],
    [t, symbol],
  );
  const columns = useMemo(() => (isPhone ? activityOnPhone(allColumns, t, symbol) : allColumns), [allColumns, isPhone, t, symbol]);
  const fetchRows = useMemo(
    () => clientTableFetch(rows, (row) => `${venuePosEventTitle(t, row, (paise) => showPaise(paise, symbol))} ${venuePosEventActor(t, row)}`, columns),
    [rows, columns, t, symbol],
  );
  return (
    <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.settings.activity')} testId="settings-activity">
      <PhoneCard>
        <DuncitTable
          tableId="venue-smart-pos-activity"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('venueSmartPos.activity.none')}
          ariaLabel={t('venueSmartPos.settings.activity')}
        />
      </PhoneCard>
    </LoadState>
  );
}
