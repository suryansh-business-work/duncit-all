import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import type { StoreCombo } from '../../graphql/combo-fields';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** What the set costs together, what that saves, and one button for all of it. */
export function ComboBuy({ combo, onAdded }: Readonly<{ combo: StoreCombo; onAdded?: (added: boolean) => void }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { addCombo } = useCart();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const added = await addCombo(combo.id);
    onAdded?.(added);
    setBusy(false);
  };
  return (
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
  );
}
