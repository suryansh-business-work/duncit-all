import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';

import { useCart } from '../../app/providers/CartProvider';
import type { StoreCartSet } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

interface CartSetBoxProps {
  set: StoreCartSet;
  /** What the set takes off this cart; 0 says nothing. */
  saving: number;
  children: ReactNode;
}

/** The wrapper around a set: its name, what it saves, its products, and the one way to take it out. */
export function CartSetBox({ set, saving, children }: Readonly<CartSetBoxProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { removeCombo } = useCart();
  const [busy, setBusy] = useState(false);
  const name = t('ecommStore.combos.partOf', { count: set.quantity, vars: { name: set.name } });
  const remove = async () => {
    setBusy(true);
    await removeCombo(set.combo_id);
    setBusy(false);
  };
  return (
    <Box role="group" aria-label={name} sx={{ border: 1, borderColor: T.inputBorder, borderRadius: `${T.radius.card}px`, bgcolor: T.surface, overflow: 'hidden' }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: '12px', px: '14px', py: '8px', bgcolor: T.brandTint }}>
        <Box sx={{ minWidth: 0 }}>
          <Link component={RouterLink} to={paths.combo(set.slug)} underline="hover" sx={{ fontWeight: 600 }}>
            {name}
          </Link>
          {saving > 0 ? <Typography sx={{ color: T.ctaInk, fontWeight: 600, fontSize: '0.9375rem' }}>{t('ecommStore.combos.save', { vars: { amount: money(saving) } })}</Typography> : null}
        </Box>
        <Link component="button" type="button" onClick={remove} disabled={busy} aria-label={t('ecommStore.combos.removeNamed', { vars: { name: set.name } })} sx={{ flexShrink: 0, color: T.muted, fontSize: '0.9375rem', minHeight: 44, textDecoration: 'underline' }}>
          {t('ecommStore.combos.remove')}
        </Link>
      </Stack>
      {children}
    </Box>
  );
}
