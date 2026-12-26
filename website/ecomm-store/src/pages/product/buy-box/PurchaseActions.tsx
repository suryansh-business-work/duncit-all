import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../../app/providers/CartProvider';
import { useStoreSettings } from '../../../app/providers/StoreSettingsProvider';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';

interface PurchaseActionsProps {
  productId: string;
  variantId: string;
  qty: number;
  onSubscribe: () => void;
  /** The quantity control, beside Add to Cart. */
  children: ReactNode;
}

/** Add to Cart beside the quantity, Buy now, and (when on) Subscribe & save. */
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
      <Stack direction="row" sx={{ gap: '12px' }}>
        {children}
        <DuncitButton variant="contained" size="large" fullWidth onClick={() => addToCart(productId, variantId, qty)}>
          {t('ecommStore.product.addToCart')}
        </DuncitButton>
      </Stack>
      <DuncitButton variant="outlined" fullWidth size="large" onClick={buyNow}>
        {t('ecommStore.product.buyNow')}
      </DuncitButton>
      {settings.autoship_enabled ? (
        <DuncitButton fullWidth size="large" startIcon={<SyncRoundedIcon />} onClick={onSubscribe} sx={{ bgcolor: T.brandTint, color: T.ink }}>
          {t('ecommStore.autoship.subscribeSave', { vars: { pct: settings.autoship_discount_pct } })}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
