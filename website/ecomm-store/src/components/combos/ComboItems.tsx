import { Link as RouterLink } from 'react-router';
import { Box, Link, Typography } from '@mui/material';

import type { StoreCombo } from '../../graphql/combo-fields';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { comboItemKey } from './ComboTray';

/** The products of a set by name, each leading to its own page. `prices`: what each costs alone. */
export function ComboItems({ combo, prices = false }: Readonly<{ combo: StoreCombo; prices?: boolean }>) {
  const money = useMoney();
  return (
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {combo.items.map((item) => (
        <Typography key={comboItemKey(item)} component="li" sx={{ py: '3px', display: 'flex', justifyContent: 'space-between', gap: '16px' }}>
          <span>
            {item.quantity > 1 ? `${item.quantity} × ` : ''}
            <Link component={RouterLink} to={paths.product(item.slug)} underline="hover">
              {item.name}
            </Link>
            {item.variant_label ? `, ${item.variant_label}` : ''}
          </span>
          {prices ? <span>{money(item.unit_price * item.quantity)}</span> : null}
        </Typography>
      ))}
    </Box>
  );
}
