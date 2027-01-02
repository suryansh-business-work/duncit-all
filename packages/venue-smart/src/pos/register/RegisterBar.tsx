import { useState } from 'react';
import { Chip, MenuItem, Stack, TextField } from '@mui/material';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import LockIcon from '@mui/icons-material/Lock';
import { DuncitButton } from '@duncit/buttons';
import { onPhone, useIsPhone } from '../../common/phone';
import type { PosRegister } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import CloseShiftDialog from './CloseShiftDialog';
import RegisterChips from './RegisterChips';
import { tillStatusSx } from './registerPhone';

interface Props {
  registers: readonly PosRegister[];
  register: PosRegister;
  symbol: string;
  onPick: (registerId: string) => void;
  onClosed: () => void;
}

/** Which till this is (a choice only when there are several), whether it is open, and the way to close it. */
export default function RegisterBar({ registers, register, symbol, onPick, onClosed }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const [closing, setClosing] = useState(false);
  const isPhone = useIsPhone();
  const shiftId = register.open_shift_id;
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }} data-testid="pos-register-bar">
      {registers.length > 1 && isPhone ? <RegisterChips registers={registers} registerId={register.id} onPick={onPick} /> : null}
      {registers.length > 1 && !isPhone ? (
        <TextField
          select
          size="small"
          label={t('venueSmartWebPos.register.label')}
          value={register.id}
          onChange={(event) => onPick(event.target.value)}
          sx={{ minWidth: (theme) => theme.spacing(25) }}
          slotProps={{ htmlInput: { 'data-testid': 'pos-register-select' } }}
        >
          {registers.map((each) => (
            <MenuItem key={each.id} value={each.id}>
              {each.name}
            </MenuItem>
          ))}
        </TextField>
      ) : null}
      <Chip
        icon={shiftId ? <LockOpenIcon /> : <LockIcon />}
        color={shiftId ? 'success' : 'default'}
        label={shiftId ? t('venueSmartWebPos.register.tillOpen', { vars: { name: register.name } }) : t('venueSmartWebPos.register.tillClosed')}
        sx={tillStatusSx}
        data-testid="pos-till-status"
      />
      {shiftId ? (
        <>
          <DuncitButton variant="outlined" size="small" onClick={() => setClosing(true)} sx={onPhone({ minHeight: 56, fontSize: 16 })} data-testid="pos-close-till">
            {t('venueSmartWebPos.shift.closeButton')}
          </DuncitButton>
          <CloseShiftDialog
            open={closing}
            shiftId={shiftId}
            symbol={symbol}
            onClose={() => setClosing(false)}
            onClosed={onClosed}
          />
        </>
      ) : null}
    </Stack>
  );
}
