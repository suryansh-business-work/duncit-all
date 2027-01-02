import { Chip } from '@mui/material';
import PasswordIcon from '@mui/icons-material/Password';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import { DuncitIconButton } from '@duncit/buttons';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import type { PosStaff } from '../../pos/pos.types';
import { asShown } from '../../pos/shared/columns';
import type { VenueSmartT } from '../../pos/shared/copy';

export interface StaffHandlers {
  onEdit: (staff: PosStaff) => void;
  onPin: (staff: PosStaff) => void;
  onRemove: (staff: PosStaff) => void;
}

/** Locked while the server's lock time is still ahead. */
export const isPinLocked = (staff: PosStaff, now: number): boolean => staff.pin_locked_until !== null && Date.parse(staff.pin_locked_until) > now;

/** The PIN column's word: locked after too many wrong tries, set, or not set yet. */
export function pinState(staff: PosStaff, now: number, t: VenueSmartT): string {
  if (isPinLocked(staff, now)) return t('venueSmartWebPos.settings.staff.pinLocked');
  return t(staff.pin_set ? 'venueSmartWebPos.settings.staff.pinSet' : 'venueSmartWebPos.settings.staff.pinNotSet');
}

/** The staff table's columns: name, role, PIN state, status, then edit / set PIN / switch off. */
export function staffColumns(t: VenueSmartT, handlers: StaffHandlers): DuncitColumn<PosStaff>[] {
  const label = (key: string) => (row: PosStaff) => t(key, { vars: { name: row.name } });
  return [
    { field: 'name', headerName: t('venueSmartWebPos.settings.staff.colName'), width: 200, type: 'text', valueGetter: (row) => row.name },
    { field: 'role', headerName: t('venueSmartWebPos.settings.staff.colRole'), width: 140, type: 'text', ...asShown<PosStaff>((row) => t(`venueSmartWebPos.settings.staff.${row.role}`)) },
    { field: 'pin', headerName: t('venueSmartWebPos.settings.staff.colPin'), width: 120, type: 'text', ...asShown<PosStaff>((row) => pinState(row, Date.now(), t)) },
    {
      field: 'active',
      headerName: t('venueSmartWebPos.settings.staff.colActive'),
      width: 140,
      type: 'text',
      ...asShown<PosStaff>((row) => t(row.active ? 'venueSmartWebPos.settings.staff.active' : 'venueSmartWebPos.settings.staff.inactive')),
      cellRenderer: (row) => (
        <Chip
          size="small"
          color={row.active ? 'success' : 'default'}
          label={t(row.active ? 'venueSmartWebPos.settings.staff.active' : 'venueSmartWebPos.settings.staff.inactive')}
        />
      ),
    },
    actionsColumn<PosStaff>({
      width: 150,
      onEdit: handlers.onEdit,
      edit: { title: t('venueSmartWebPos.settings.staff.edit'), ariaLabel: label('venueSmartWebPos.settings.staff.editTitle') },
      onDelete: handlers.onRemove,
      delete: {
        title: t('venueSmartWebPos.settings.staff.remove'),
        ariaLabel: label('venueSmartWebPos.settings.staff.removeTitle'),
        icon: <PersonOffIcon fontSize="small" />,
        disabled: (row) => !row.active,
      },
      renderExtra: (row) => (
        <DuncitIconButton
          size="small"
          onClick={() => handlers.onPin(row)}
          aria-label={t('venueSmartWebPos.settings.staff.pinTitle', { vars: { name: row.name } })}
          title={t('venueSmartWebPos.settings.staff.setPin')}
          data-testid={`staff-pin-${row.id}`}
        >
          <PasswordIcon fontSize="small" />
        </DuncitIconButton>
      ),
    }),
  ];
}
