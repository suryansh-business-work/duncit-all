import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import type { StoreCombo, StoreComboItem } from '../../graphql/combo-fields';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { withMotion } from '../../theme/motion';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

/** Side by side at rest; pointed at or just added, the products move together into one set. */
const TRAY_SX = {
  justifyContent: 'center',
  alignItems: 'center',
  gap: '8px',
  height: { xs: 180, md: 220 },
  px: '16px',
  bgcolor: T.brandTint,
  '& > *': { flex: '0 1 150px', minWidth: 0 },
  ...withMotion({ '& > *': { transition: 'margin 320ms cubic-bezier(.2,.8,.2,1)' }, '.combo-card:hover & > * + *, .combo-card[data-together="true"] & > * + *': { ml: '-28px' } }),
} as const;

const itemKey = (item: StoreComboItem) => `${item.product_id}:${item.variant_id}`;

function Tray({ combo }: Readonly<{ combo: StoreCombo }>) {
  if (combo.image_url) {
    return (
      <Box sx={{ bgcolor: T.brandTint, height: { xs: 180, md: 220 }, display: 'grid', placeItems: 'center' }}>
        <StoreImage src={combo.image_url} alt="" width={360} height={220} sx={{ height: { xs: 180, md: 220 }, aspectRatio: 'auto' }} />
      </Box>
    );
  }
  return (
    <Stack direction="row" sx={TRAY_SX}>
      {combo.items.map((item) => (
        <StoreImage key={itemKey(item)} src={item.image_url} alt="" width={150} height={170} />
      ))}
    </Stack>
  );
}

/** One set: its products, what it costs together, what that saves, and one button for all of it. */
export function ComboCard({ combo }: Readonly<{ combo: StoreCombo }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { addCombo } = useCart();
  const [busy, setBusy] = useState(false);
  const [together, setTogether] = useState(false);
  const add = async () => {
    setBusy(true);
    setTogether(await addCombo(combo.id));
    setBusy(false);
  };
  return (
    <Stack component="article" className="combo-card" data-together={together} sx={{ height: '100%', bgcolor: T.surface, borderRadius: `${T.radius.card}px`, overflow: 'hidden' }}>
      <Tray combo={combo} />
      <Stack sx={{ flexGrow: 1, p: { xs: '20px', md: '24px' }, gap: '10px' }}>
        <Typography variant="h3" sx={{ fontSize: '1.5rem' }}>
          {combo.name}
        </Typography>
        {combo.description ? <Typography sx={{ color: T.muted }}>{combo.description}</Typography> : null}
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {combo.items.map((item) => (
            <Typography key={itemKey(item)} component="li" sx={{ py: '3px' }}>
              {item.quantity > 1 ? `${item.quantity} × ` : ''}
              <Link component={RouterLink} to={paths.product(item.slug)} underline="hover">
                {item.name}
              </Link>
              {item.variant_label ? `, ${item.variant_label}` : ''}
            </Typography>
          ))}
        </Box>
        <Stack direction="row" sx={{ mt: 'auto', pt: '8px', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <Box>
            <Typography sx={{ fontWeight: 600, fontSize: '1.5rem', lineHeight: 1.2 }}>{money(combo.price)}</Typography>
            <Typography sx={{ color: T.subtle, fontSize: '0.9375rem' }}>{t('ecommStore.combos.oneByOne', { vars: { price: money(combo.items_total) } })}</Typography>
            <Typography sx={{ color: T.ctaInk, fontWeight: 600 }}>{t('ecommStore.combos.save', { vars: { amount: money(combo.saving) } })}</Typography>
          </Box>
          {combo.available ? (
            <DuncitButton variant="contained" loading={busy} onClick={add} aria-label={t('ecommStore.combos.addNamed', { vars: { name: combo.name } })}>
              {t('ecommStore.combos.add')}
            </DuncitButton>
          ) : (
            <Typography sx={{ color: T.subtle, fontWeight: 500 }}>{t('ecommStore.card.outOfStock')}</Typography>
          )}
        </Stack>
      </Stack>
    </Stack>
  );
}
