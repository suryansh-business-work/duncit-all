import { IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { layout } from '@duncit/auth-tokens';
import { VENUE_POS_GUESTS_MAX } from '@duncit/utils';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import type { NewBill } from './orderType';
import { useTableOptions } from './useTableOptions';

interface FieldsProps {
  bill: NewBill;
  onBill: (bill: NewBill) => void;
}

/** A round, soft 44px step button. */
const STEP_SX = { width: layout.touchTargetIos, height: layout.touchTargetIos, bgcolor: 'action.hover' };

/** How many are sitting down, from one: − and + at the edges, the count between. */
function GuestsStepper({ bill, onBill }: Readonly<FieldsProps>) {
  const { t } = useVenueSmartCopy();
  const { guests } = bill;
  const name = t('venueSmartPos.newBill.guest');
  return (
    <Stack spacing={1} data-testid="pos-new-guests">
      <Typography variant="body2">{t('venueSmartPos.newBill.guests')}</Typography>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }} data-testid="pos-new-guests-row">
        <IconButton disabled={guests <= 1} onClick={() => onBill({ ...bill, guests: guests - 1 })} aria-label={t('venueSmartPos.qty.less', { vars: { name } })} sx={STEP_SX}>
          <RemoveIcon fontSize="small" />
        </IconButton>
        <Typography variant="h5" component="output" aria-live="polite" data-testid="pos-new-guests-count">
          {guests}
        </Typography>
        <IconButton disabled={guests >= VENUE_POS_GUESTS_MAX} onClick={() => onBill({ ...bill, guests: guests + 1 })} aria-label={t('venueSmartPos.qty.more', { vars: { name } })} sx={STEP_SX}>
          <AddIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Stack>
  );
}

function TableSelect({ venueId, bill, onBill }: Readonly<FieldsProps & { venueId: string }>) {
  const { t } = useVenueSmartCopy();
  const { options, loading, error, onRetry } = useTableOptions(venueId);
  return (
    <LoadState loading={loading} error={error} onRetry={onRetry} testId="pos-new-tables">
      <TextField
        select
        fullWidth
        size="small"
        id="pos-new-table"
        label={t('venueSmartPos.newBill.table')}
        value={bill.tableId}
        onChange={(event) => onBill({ ...bill, tableId: event.target.value })}
        slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      >
        {options.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
    </LoadState>
  );
}

/** Dining in: how many guests, and their table while Tables is switched on. */
export default function DineInFields({ venueId, withTables, bill, onBill }: Readonly<FieldsProps & { venueId: string; withTables: boolean }>) {
  return (
    <Stack spacing={1.5}>
      <GuestsStepper bill={bill} onBill={onBill} />
      {withTables ? <TableSelect venueId={venueId} bill={bill} onBill={onBill} /> : null}
    </Stack>
  );
}
