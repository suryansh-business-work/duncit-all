import { Stack, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { venuePosShiftRows } from '@duncit/utils';
import type { PosShift } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';

interface Props {
  shift: PosShift;
  symbol: string;
  onClose: () => void;
  testId: string;
}

/** A shift's figures line by line, as the server has them, with the browser's own print. Goes inside a printable dialog. */
export default function ShiftSummary({ shift, symbol, onClose, testId }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const rows = venuePosShiftRows(t, shift, { money: (paise) => showPaise(paise, symbol), when: (iso) => formatDateTime(iso) });
  return (
    <Stack spacing={2}>
      <Stack component="dl" spacing={0.5} sx={{ m: 0 }} data-testid={`${testId}-rows`}>
        {rows.map((row) => (
          <Stack key={row.key} direction="row" spacing={2} sx={{ justifyContent: 'space-between' }} data-testid={`${testId}-${row.key}`}>
            <Typography component="dt" variant="body2" color="text.secondary">
              {row.label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right', fontWeight: 'fontWeightBold' }}>
              {row.value}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }} data-no-print>
        <DuncitButton startIcon={<PrintIcon />} onClick={() => globalThis.print()} data-testid={`${testId}-print`}>
          {t('venueSmartPos.summary.print')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onClose} data-testid={`${testId}-done`}>
          {t('venueSmartWebPos.common.close')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
