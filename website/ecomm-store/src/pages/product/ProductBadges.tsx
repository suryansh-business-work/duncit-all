import { Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import type { ReactNode } from 'react';

import type { StoreProduct } from '../../graphql/product';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

function Note({ icon, text }: Readonly<{ icon: ReactNode; text: string }>) {
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', gap: '8px', color: T.muted }}>
      {icon}
      <Typography>{text}</Typography>
    </Stack>
  );
}

/** Whether it is a best seller, Cash on Delivery and the return window, as quiet ticked lines. */
export function ProductBadges({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useStoreT();
  const tick = <CheckRoundedIcon fontSize="small" aria-hidden />;
  return (
    <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, gap: '6px' }}>
      {product.is_bestseller ? <Note icon={<TrendingUpRoundedIcon fontSize="small" aria-hidden />} text={t('ecommStore.card.bestseller')} /> : null}
      {product.cod_available ? <Note icon={tick} text={t('ecommStore.product.cod')} /> : null}
      {product.returnable && product.return_window_days > 0 ? <Note icon={tick} text={t('ecommStore.product.returnable', { vars: { days: product.return_window_days } })} /> : null}
      {product.returnable ? null : <Note icon={<InfoOutlinedIcon fontSize="small" aria-hidden />} text={t('ecommStore.product.notReturnable')} />}
    </Stack>
  );
}
