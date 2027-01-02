import { List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PasswordIcon from '@mui/icons-material/Password';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import type { PosStaff } from '../../pos/pos.types';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import { Disc } from '../phone/phoneParts';

interface Props {
  staff: PosStaff;
  onPin: (staff: PosStaff) => void;
  onRemove: (staff: PosStaff) => void;
}

/** On a phone the row opens the person, so their PIN and switching them off are inside the sheet. */
export default function StaffPhoneActions({ staff, onPin, onRemove }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const rows = [
    {
      key: 'pin',
      label: t(staff.pin_set ? 'venueSmartPos.staff.changePin' : 'venueSmartPos.staff.setPin'),
      icon: <PasswordIcon fontSize="small" />,
      run: () => onPin(staff),
      disabled: false,
    },
    {
      key: 'remove',
      label: t('venueSmartPos.staff.remove'),
      icon: <PersonOffIcon fontSize="small" />,
      run: () => onRemove(staff),
      disabled: !staff.active,
    },
  ];
  return (
    <List disablePadding>
      {rows.map((row) => (
        <ListItemButton key={row.key} divider disabled={row.disabled} onClick={row.run} data-testid={`staff-sheet-${row.key}`}>
          <ListItemIcon>
            <Disc>{row.icon}</Disc>
          </ListItemIcon>
          <ListItemText primary={row.label} sx={{ ml: 1.5 }} />
          <ChevronRightIcon fontSize="small" color="action" />
        </ListItemButton>
      ))}
    </List>
  );
}
