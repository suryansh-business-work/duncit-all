import { useState } from 'react';
import { Badge, Box, ButtonBase, Typography } from '@mui/material';
import FmdGoodOutlinedIcon from '@mui/icons-material/FmdGoodOutlined';

import { usePincode } from '../lib/usePincode';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';
import { PincodeDialog } from './pincode-form';

/** "Deliver to 400001": opens the pincode dialog. On a phone the pin alone, with a red dot until a pincode is set. */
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
        sx={{ minWidth: 44, minHeight: 44, maxWidth: '100%', gap: '6px', borderRadius: T.radius.pill, justifyContent: 'center', color: 'inherit', fontFamily: 'inherit', fontSize: '0.8125rem', '&:hover': { textDecoration: 'underline' } }}
      >
        <Badge variant="dot" invisible={pincode !== ''} sx={{ '& .MuiBadge-badge': { bgcolor: T.brand, display: { md: 'none' } } }}>
          <FmdGoodOutlinedIcon aria-hidden sx={{ display: 'block', fontSize: { xs: '1.25rem', md: '1rem' } }} />
        </Badge>
        <Typography component="span" noWrap aria-hidden sx={{ font: 'inherit', display: { xs: 'none', md: 'block' } }}>
          {t('ecommStore.deliverTo.caption')}{' '}
          <Box component="span" sx={{ fontWeight: 700 }}>
            {place}
          </Box>
        </Typography>
      </ButtonBase>
      <PincodeDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
