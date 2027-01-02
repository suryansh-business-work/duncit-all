import { useId, useState } from 'react';
import { ButtonBase, Menu, MenuItem, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { PACK_WEIGHT } from '@duncit/regex';
import { markdownToPlainText } from '@duncit/utils';

import type { StoreCardOption, StoreProductCard } from '../../graphql/catalog';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

const LINE_SX = { fontSize: '0.75rem', lineHeight: 1.2, color: T.subtle } as const;

/** One line of text that is also the size picker; the invisible box around it makes it a full touch target. */
const PICKER_SX = {
  ...LINE_SX,
  position: 'relative',
  alignSelf: 'flex-start',
  maxWidth: '100%',
  gap: '2px',
  fontFamily: 'inherit',
  borderRadius: '4px',
  '&::after': { content: '""', position: 'absolute', inset: '-6px -4px -22px' },
  '&.Mui-focusVisible': { outline: 2, outlineColor: T.ink, outlineOffset: 2 },
} as const;

interface CardSubtitleProps {
  product: StoreProductCard;
  options: StoreCardOption[];
  chosen: StoreCardOption | undefined;
  onPick: (variantId: string) => void;
}

/**
 * The line under a card's name: for a product with sizes, the one priced and how
 * many there are, opening the list to pick another; else its short description.
 */
export function CardSubtitle({ product, options, chosen, onPick }: Readonly<CardSubtitleProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  if (options.length === 0) {
    const summary = markdownToPlainText(product.short_description);
    return summary ? (
      <Typography noWrap sx={LINE_SX}>
        {summary}
      </Typography>
    ) : null;
  }

  const label = chosen?.label ?? options[0].label;
  const key = PACK_WEIGHT.test(label) ? 'ecommStore.card.packSizes' : 'ecommStore.card.optionCount';
  const text = t(key, { vars: { label, count: options.length } });

  return (
    <>
      <ButtonBase
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? menuId : undefined}
        aria-label={t('ecommStore.card.chooseSize', { vars: { current: text, name: product.title } })}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={PICKER_SX}
      >
        <Typography component="span" noWrap sx={LINE_SX}>
          {text}
        </Typography>
        <ExpandMoreRoundedIcon sx={{ fontSize: 14 }} aria-hidden />
      </ButtonBase>
      <Menu id={menuId} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ list: { 'aria-label': t('ecommStore.card.sizes', { vars: { name: product.title } }) } }}>
        {options.map((option) => (
          <MenuItem
            key={option.variant_id}
            selected={option.variant_id === chosen?.variant_id}
            disabled={!option.in_stock}
            onClick={() => {
              onPick(option.variant_id);
              setAnchor(null);
            }}
            sx={{ minHeight: 44 }}
          >
            {t('ecommStore.card.sizeOption', { vars: { label: option.label, price: money(option.price) } })}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
