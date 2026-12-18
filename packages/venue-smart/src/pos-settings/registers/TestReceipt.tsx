import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { DuncitButton } from '@duncit/buttons';
import { useVenueSmartCopy } from '../../pos/shared/copy';
import PosDialog from '../../pos/shared/PosDialog';

/** A slip to check the printer with — the till, its paper width and one plain line — through the print the receipts use. */
export default function TestReceipt({ till, width }: Readonly<{ till: string; width: string }>) {
  const { t } = useVenueSmartCopy();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <DuncitButton type="button" variant="outlined" startIcon={<PrintIcon />} onClick={() => setOpen(true)} data-testid="register-test-receipt">
        {t('venueSmartPos.testReceipt.button')}
      </DuncitButton>
      <PosDialog open={open} printable title={t('venueSmartPos.testReceipt.title')} onClose={close} testId="test-receipt-dialog">
        <Stack spacing={2}>
          {till.trim() ? <Typography sx={{ fontWeight: 'fontWeightBold' }}>{till.trim()}</Typography> : null}
          <Typography variant="body2">{t('venueSmartPos.testReceipt.width', { vars: { mm: width } })}</Typography>
          <Typography variant="body2">{t('venueSmartPos.testReceipt.body')}</Typography>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }} data-no-print>
            <DuncitButton type="button" onClick={close} data-testid="test-receipt-close">
              {t('venueSmartWebPos.common.close')}
            </DuncitButton>
            <DuncitButton type="button" variant="contained" startIcon={<PrintIcon />} onClick={() => globalThis.print()} data-testid="test-receipt-print">
              {t('venueSmartPos.testReceipt.print')}
            </DuncitButton>
          </Stack>
        </Stack>
      </PosDialog>
    </>
  );
}
