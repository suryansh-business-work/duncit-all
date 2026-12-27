import { Box, Stack } from '@mui/material';

import type { StoreCombo, StoreComboItem } from '../../graphql/combo-fields';
import { withMotion } from '../../theme/motion';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

export const comboItemKey = (item: StoreComboItem) => `${item.product_id}:${item.variant_id}`;

const HEIGHT = { card: { xs: 180, md: 220 }, page: { xs: 260, md: 460 } } as const;

/** Side by side at rest; pointed at or just added, the products move together into one set. */
const TOGETHER_SX = withMotion({ '& > *': { transition: 'margin 320ms cubic-bezier(.2,.8,.2,1)' }, '.combo-card:hover & > * + *, .combo-card[data-together="true"] & > * + *': { ml: '-28px' } });

/** The set's own picture, or its products side by side on sand. `large`: the set's own page. */
export function ComboTray({ combo, large = false }: Readonly<{ combo: StoreCombo; large?: boolean }>) {
  const height = large ? HEIGHT.page : HEIGHT.card;
  if (combo.image_url) {
    return (
      <Box sx={{ bgcolor: T.brandTint, height, display: 'grid', placeItems: 'center' }}>
        <StoreImage src={combo.image_url} alt="" width={large ? 640 : 360} height={large ? 460 : 220} eager={large} sx={{ height, aspectRatio: 'auto' }} />
      </Box>
    );
  }
  return (
    <Stack direction="row" sx={{ justifyContent: 'center', alignItems: 'center', gap: '8px', height, px: { xs: '16px', md: large ? '40px' : '16px' }, bgcolor: T.brandTint, '& > *': { flex: large ? '0 1 230px' : '0 1 150px', minWidth: 0 }, ...TOGETHER_SX }}>
      {combo.items.map((item) => (
        <StoreImage key={comboItemKey(item)} src={item.image_url} alt="" width={large ? 230 : 150} height={large ? 270 : 170} eager={large} />
      ))}
    </Stack>
  );
}
