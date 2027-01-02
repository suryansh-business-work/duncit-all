import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../../app/providers/CartProvider';
import { useStoreSettings } from '../../../app/providers/StoreSettingsProvider';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';

const ACTIONS_SX = { display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'auto minmax(0, 1fr) minmax(0, 1fr)' }, alignItems: 'center', gap: '12px' } as const;

interface PurchaseActionsProps {
  productId: string;
  variantId: string;
  qty: number;
  onSubscribe: () => void;
  /** The quantity control. */
  children: ReactNode;
}

/** The quantity, Add to Cart, Buy now, and (when on) Subscribe & save. */
export function PurchaseActions({ productId, variantId, qty, onSubscribe, children }: Readonly<PurchaseActionsProps>) {
  const { t } = useStoreT();
  const navigate = useNavigate();
  const settings = useStoreSettings();
  const { addToCart } = useCart();
  const buyNow = async () => {
    if (await addToCart(productId, variantId, qty)) navigate(paths.checkout);
  };
  return (
    <Stack sx={{ gap: '12px' }}>
      {/* Add to Cart and Buy now side by side; on a phone the quantity has its own line above them. */}
      <Box sx={ACTIONS_SX}>
        <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, justifySelf: 'start' }}>{children}</Box>
        <DuncitButton variant="contained" size="large" fullWidth onClick={() => addToCart(productId, variantId, qty)}>
          {t('ecommStore.product.addToCart')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="inherit" fullWidth size="large" onClick={buyNow} sx={{ bgcolor: T.surface, borderColor: T.border }}>
          {t('ecommStore.product.buyNow')}
        </DuncitButton>
      </Box>
      {settings.autoship_enabled ? (
        <DuncitButton fullWidth size="large" startIcon={<SyncRoundedIcon />} onClick={onSubscribe} sx={{ bgcolor: T.brandTint, color: T.ink }}>
          {t('ecommStore.autoship.subscribeSave', { vars: { pct: settings.autoship_discount_pct } })}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
