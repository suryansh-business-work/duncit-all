import { IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { VENUE_POS_GUESTS_MAX } from '@duncit/utils';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import type { NewBill } from './orderType';
import { useTableOptions } from './useTableOptions';

interface FieldsProps {
  bill: NewBill;
  onBill: (bill: NewBill) => void;
}

/** How many are sitting down, from one. */
function GuestsStepper({ bill, onBill }: Readonly<FieldsProps>) {
  const { t } = useVenueSmartCopy();
  const { guests } = bill;
  const name = t('venueSmartPos.newBill.guest');
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="pos-new-guests">
      <Typography variant="body2">{t('venueSmartPos.newBill.guests')}</Typography>
      <IconButton size="small" disabled={guests <= 1} onClick={() => onBill({ ...bill, guests: guests - 1 })} aria-label={t('venueSmartPos.qty.less', { vars: { name } })}>
        <RemoveIcon fontSize="small" />
      </IconButton>
      <Typography component="output" aria-live="polite" data-testid="pos-new-guests-count">
        {guests}
      </Typography>
      <IconButton size="small" disabled={guests >= VENUE_POS_GUESTS_MAX} onClick={() => onBill({ ...bill, guests: guests + 1 })} aria-label={t('venueSmartPos.qty.more', { vars: { name } })}>
        <AddIcon fontSize="small" />
      </IconButton>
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
