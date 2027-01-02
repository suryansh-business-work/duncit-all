import { Box } from '@mui/material';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn } from '@duncit/table';
import { venuePosEventActor, venuePosEventTitle } from '@duncit/utils';
import type { PosRegister, PosShift, PosStaff } from '../../pos/pos.types';
import type { VenueSmartT } from '../../pos/shared/copy';
import { showPaise } from '../../pos/shared/money';
import type { PosEvent } from '../settings.documents';
import { isPinLocked } from '../staff/staffColumns';
import { Disc, RowText, SoftChip, dotSx, phoneColumns } from './phoneParts';

function tillWord(register: PosRegister, t: VenueSmartT): string {
  if (!register.active) return t('venueSmartPos.register.off');
  return register.open_shift_id ? t('venueSmartPos.register.shiftOpen') : t('venueSmartPos.register.ready');
}

/** A till on a phone: its name and place, then whether its shift is open. */
export const registersOnPhone = (columns: DuncitColumn<PosRegister>[], t: VenueSmartT) =>
  phoneColumns(columns, [
    {
      field: 'name',
      width: 200,
      cellRenderer: (row) => (
        <RowText
          lead={
            <Disc>
              <PointOfSaleIcon fontSize="small" />
            </Disc>
          }
          title={row.name}
          sub={row.location}
        />
      ),
    },
    { field: 'till', width: 120, sortValue: (row) => tillWord(row, t), cellRenderer: (row) => <SoftChip label={tillWord(row, t)} /> },
  ]);

function staffWord(staff: PosStaff, t: VenueSmartT): string {
  if (!staff.active) return t('venueSmartPos.staff.off');
  if (isPinLocked(staff, Date.now())) return t('venueSmartPos.staff.locked');
  return staff.pin_set ? t('venueSmartPos.staff.pinSet') : t('venueSmartPos.staff.noPin');
}

/** A person on a phone: initial, name and role, then the one thing to know about their PIN. */
export const staffOnPhone = (columns: DuncitColumn<PosStaff>[], t: VenueSmartT) =>
  phoneColumns(columns, [
    {
      field: 'name',
      width: 190,
      cellRenderer: (row) => (
        <RowText lead={<Disc>{row.name.charAt(0).toUpperCase()}</Disc>} title={row.name} sub={t(`venueSmartWebPos.settings.staff.${row.role}`)} />
      ),
    },
    { field: 'active', width: 130, sortValue: (row) => staffWord(row, t), cellRenderer: (row) => <SoftChip label={staffWord(row, t)} /> },
  ]);

/** A shift on a phone: register, who and when and how many bills, then the total and Print. */
export const shiftsOnPhone = (columns: DuncitColumn<PosShift>[], t: VenueSmartT) =>
  phoneColumns(columns, [
    {
      field: 'register_name',
      width: 170,
      cellRenderer: (row) => (
        <RowText
          title={row.register_name}
          sub={[
            t(`venueSmartWebPos.settings.shifts.${row.status}`),
            row.cashier_name,
            formatDateTime(row.opened_at),
            t('venueSmartPos.close.paidBills', { vars: { count: row.order_count } }),
          ].join(' · ')}
        />
      ),
    },
    { field: 'total', width: 90 },
    { field: 'actions', width: 70 },
  ]);

/** An event on a phone: a dot, what happened, then who and when. */
export const activityOnPhone = (columns: DuncitColumn<PosEvent>[], t: VenueSmartT, symbol: string) =>
  phoneColumns(columns, [
    {
      field: 'what',
      width: 310,
      cellRenderer: (row) => (
        <RowText
          lead={<Box aria-hidden sx={dotSx} />}
          title={venuePosEventTitle(t, row, (paise) => showPaise(paise, symbol))}
          sub={`${venuePosEventActor(t, row)} · ${formatDateTime(row.created_at)}`}
        />
      ),
    },
  ]);
