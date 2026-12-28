import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';

import type { StoreCardOption, StoreProductCard } from '../../graphql/catalog';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** How many sizes fit under the name; the rest are on the product's page. */
const SHOWN = 3;

const CHIP_SX = {
  border: 1,
  borderColor: T.inputBorder,
  borderRadius: '10px !important',
  color: T.ink,
  bgcolor: 'transparent',
  minHeight: 32,
  px: '10px',
  py: 0,
  fontSize: '0.875rem',
  fontWeight: 500,
  lineHeight: 1.2,
  textTransform: 'none',
  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: T.navBar, color: T.onBrand, borderColor: T.navBar },
  '&.Mui-disabled': { color: T.subtle, borderColor: T.border, textDecoration: 'line-through' },
} as const;

/** The group is only a name here: its chips wrap in one run with the "+2", each with its whole border (MUI hides the inner ones). */
const GROUP_SX = {
  display: 'contents',
  '& .MuiToggleButtonGroup-middleButton, & .MuiToggleButtonGroup-lastButton': {
    ml: 0,
    borderLeft: 1,
    borderLeftColor: T.inputBorder,
    '&.Mui-selected': { borderLeftColor: T.navBar },
    '&.Mui-disabled': { borderLeftColor: T.border },
  },
} as const;

/** The card's product as the picked size: that one's price and stock, and what its cart button adds. */
export function sizedProduct(product: StoreProductCard, option: StoreCardOption | undefined): StoreProductCard {
  if (!option) return product;
  const { variant_id, price, mrp, discount_pct, lowest_price_30d, in_stock } = option;
  return { ...product, lead_variant_id: variant_id, price, mrp, discount_pct, lowest_price_30d, in_stock, has_variants: false };
}

/** A card's size: the one it prices, until the shopper picks another. A product with a single size has nothing to pick. */
export function useCardSize(product: StoreProductCard) {
  const [picked, setPicked] = useState('');
  const options = product.options.length > 1 ? product.options : [];
  const chosen = options.find((option) => option.variant_id === (picked || product.lead_variant_id));
  return { options, chosen, pick: setPicked, sized: sizedProduct(product, chosen) };
}

/** The sizes a card shows: the first few, with the one it prices always among them. */
export function shownSizes(options: StoreCardOption[], priced: string): StoreCardOption[] {
  const first = options.slice(0, SHOWN);
  const lead = options.find((option) => option.variant_id === priced);
  return !lead || first.includes(lead) ? first : [lead, ...first.slice(0, SHOWN - 1)];
}

interface CardSizesProps {
  product: StoreProductCard;
  options: StoreCardOption[];
  value: string;
  onPick: (variantId: string) => void;
}

/** The sizes as small chips, with a "+2" to the product's page when there are more. */
export function CardSizes({ product, options, value, onPick }: Readonly<CardSizesProps>) {
  const { t } = useStoreT();
  if (options.length === 0) return null;
  const more = options.length - SHOWN;
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      <ToggleButtonGroup
        exclusive
        value={value}
        aria-label={t('ecommStore.card.sizes', { vars: { name: product.title } })}
        onChange={(_event, next: string | null) => {
          if (next) onPick(next);
        }}
        sx={GROUP_SX}
      >
        {shownSizes(options, product.lead_variant_id).map((option) => (
          <ToggleButton key={option.variant_id} value={option.variant_id} disabled={!option.in_stock} sx={CHIP_SX}>
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {more > 0 ? (
        <Link
          component={RouterLink}
          to={paths.product(product.slug)}
          underline="hover"
          aria-label={t('ecommStore.card.moreSizesNamed', { count: more, vars: { name: product.title } })}
          sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 32, px: '4px', color: T.muted, fontSize: '0.875rem', fontWeight: 600 }}
        >
          {t('ecommStore.card.moreSizes', { vars: { count: more } })}
        </Link>
      ) : null}
    </Stack>
  );
}
