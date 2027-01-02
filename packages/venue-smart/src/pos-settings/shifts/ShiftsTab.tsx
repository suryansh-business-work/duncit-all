import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitRoundButton } from '@duncit/buttons';
import { DuncitTable, actionsColumn, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import ShiftSummary from '../../pos/register/ShiftSummary';
import { POS_SHIFTS } from '../../pos/pos.documents';
import type { PosShift } from '../../pos/pos.types';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import LoadState from '../../pos/shared/LoadState';
import { useReread } from '../../common/host';
import { showPaise } from '../../pos/shared/money';
import PosDialog from '../../pos/shared/PosDialog';
import { useIsPhone } from '../../common/phone';
import { PhoneCard } from '../phone/phoneParts';
import { shiftsOnPhone } from '../phone/phoneRows';

interface Props {
  venueId: string;
  symbol: string;
}

/** The latest shifts, newest first (the server's order and its cap). */
const SHIFT_LIMIT = 50;
const KEY = 'venueSmartWebPos.settings.shifts';
const getRowId = (row: PosShift) => row.id;
const atTime = (date: Date) => formatDateTime(date);

/** Paise as money, or the plain none word while the server has no figure yet (an open till). */
const moneyOr = (paise: number | null, symbol: string, none: string) => (paise === null ? none : showPaise(paise, symbol));

/** Every till shift: who opened it, when, what it took, and — once closed — the cash counted against the cash expected. */
export default function ShiftsTab({ venueId, symbol }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const isPhone = useIsPhone();
  const { data, error, refetch } = useQuery(POS_SHIFTS, { variables: { venue_id: venueId, limit: SHIFT_LIMIT }, fetchPolicy: 'cache-and-network' });
  const rows = useMemo(() => data?.venueShifts ?? [], [data]);
  const none = t('venueSmartWebPos.common.none');
  const [printing, setPrinting] = useState<PosShift | null>(null);
  const close = () => setPrinting(null);

  const allColumns = useMemo<DuncitColumn<PosShift>[]>(
    () => [
      { field: 'register_name', headerName: t(`${KEY}.colRegister`), width: 150, type: 'text', valueGetter: (row) => row.register_name },
      { field: 'cashier_name', headerName: t(`${KEY}.colCashier`), width: 150, type: 'text', valueGetter: (row) => row.cashier_name },
      dateColumn<PosShift>({ field: 'opened_at', headerName: t(`${KEY}.colOpened`), width: 170, hide: false, formatDate: atTime }),
      dateColumn<PosShift>({ field: 'closed_at', headerName: t(`${KEY}.colClosed`), width: 170, hide: false, formatDate: atTime }),
      {
        field: 'status',
        headerName: t(`${KEY}.colStatus`),
        width: 110,
        type: 'text',
        valueGetter: (row) => t(`${KEY}.${row.status}`),
        cellRenderer: (row) => <Chip size="small" color={row.status === 'OPEN' ? 'success' : 'default'} label={t(`${KEY}.${row.status}`)} />,
      },
      { field: 'total', headerName: t(`${KEY}.colTotal`), width: 120, type: 'number', valueGetter: (row) => moneyOr(row.totals?.total_paise ?? null, symbol, none) },
      { field: 'expected', headerName: t(`${KEY}.colExpected`), width: 130, type: 'number', valueGetter: (row) => moneyOr(row.expected_cash_paise, symbol, none) },
      { field: 'counted', headerName: t(`${KEY}.colCounted`), width: 130, type: 'number', valueGetter: (row) => moneyOr(row.counted_cash_paise, symbol, none) },
      { field: 'difference', headerName: t(`${KEY}.colDifference`), width: 120, type: 'number', valueGetter: (row) => moneyOr(row.difference_paise, symbol, none) },
      actionsColumn<PosShift>({
        width: 90,
        renderExtra: (row) => (
          <DuncitRoundButton
            size="small"
            onClick={() => setPrinting(row)}
            aria-label={`${t('venueSmartPos.summary.print')}: ${row.register_name}, ${formatDateTime(row.opened_at)}`}
            data-testid={`shift-print-${row.id}`}
          >
            <PrintIcon fontSize="small" />
          </DuncitRoundButton>
        ),
      }),
    ],
    [t, symbol, none],
  );
  const columns = useMemo(() => (isPhone ? shiftsOnPhone(allColumns, t) : allColumns), [allColumns, isPhone, t]);
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => `${row.register_name} ${row.cashier_name}`, columns), [rows, columns]);

  return (
    <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.settings.shifts')} testId="settings-shifts">
      <PhoneCard>
        <DuncitTable
          tableId="venue-smart-pos-shifts"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t(`${KEY}.empty`)}
          ariaLabel={t('venueSmartWebPos.settings.shiftsTab')}
        />
      </PhoneCard>
      {printing ? (
        <PosDialog open printable title={t('venueSmartPos.summary.title')} onClose={close} testId="shift-summary-dialog">
          <ShiftSummary shift={printing} symbol={symbol} onClose={close} testId="shift-summary" />
        </PosDialog>
      ) : null}
    </LoadState>
  );
}
