import { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import FmdGoodOutlinedIcon from '@mui/icons-material/FmdGoodOutlined';

import { usePincode } from '../lib/usePincode';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';
import { PincodeDialog } from './pincode-form';

/** "Deliver to 400001": opens the pincode dialog. */
export function DeliverToPill() {
  const { t } = useStoreT();
  const [pincode] = usePincode();
  const [open, setOpen] = useState(false);
  const place = pincode || t('ecommStore.deliverTo.choose');
  return (
    <>
      <ButtonBase
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('ecommStore.deliverTo.change', { vars: { place } })}
        sx={{ minHeight: 44, maxWidth: '100%', gap: { xs: '6px', md: '10px' }, borderRadius: T.radius.pill, textAlign: 'left', color: T.ink, fontFamily: 'inherit', fontSize: { xs: '0.875rem', md: '0.9375rem' }, '&:hover': { textDecoration: 'underline' } }}
      >
        <FmdGoodOutlinedIcon aria-hidden sx={{ fontSize: '1.375rem' }} />
        <Typography component="span" noWrap aria-hidden sx={{ font: 'inherit' }}>
          <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
            {t('ecommStore.deliverTo.caption')}{' '}
          </Box>
          <Box component="span" sx={{ fontWeight: 600 }}>
            {place}
          </Box>
        </Typography>
      </ButtonBase>
      <PincodeDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
