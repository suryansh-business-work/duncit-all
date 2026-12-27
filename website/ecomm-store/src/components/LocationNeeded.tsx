import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import FmdGoodOutlinedIcon from '@mui/icons-material/FmdGoodOutlined';
import { DuncitButton } from '@duncit/buttons';

import { useStoreT } from '../i18n';
import { PincodeDialog } from './pincode-form';

/** In place of the checkout button until the store knows where to deliver: says so, and opens the location dialog. */
export function LocationNeeded() {
  const { t } = useStoreT();
  const [open, setOpen] = useState(false);
  return (
    <Stack spacing={1.5}>
      <Typography role="status">{t('ecommStore.deliverTo.needed')}</Typography>
      <DuncitButton variant="contained" size="large" fullWidth startIcon={<FmdGoodOutlinedIcon />} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('ecommStore.deliverTo.allow')}
      </DuncitButton>
      <PincodeDialog asking open={open} onClose={() => setOpen(false)} />
    </Stack>
  );
}
