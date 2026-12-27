import { useId } from 'react';
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';

import type { StoreProductOption } from '../../graphql/product';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../../components/StoreImage';
import type { Selection, ValueState } from './useVariantSelection';

interface VariantPickerProps {
  options: StoreProductOption[];
  selection: Selection;
  stateOf: (option: string, value: string) => ValueState;
  onChoose: (option: string, value: string) => void;
  /** A value's own photo: a colour is picked by how it looks. */
  photoOf: (option: string, value: string) => string;
}

const VALUE_SX = {
  border: 1,
  borderColor: T.inputBorder,
  color: T.ink,
  px: '18px',
  minHeight: 44,
  bgcolor: T.surface,
  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: T.navBar, borderColor: T.ink, color: T.onBrand },
} as const;

/** A colour with a photo for every value is picked from the photos; the chosen one's name stands beside the heading. */
const isColour = (name: string) => /^colou?r$/i.test(name);
const SWATCH_SX = { width: 72, height: 72, p: '5px', borderRadius: `${T.radius.panel}px !important`, '&.Mui-selected, &.Mui-selected:hover': { bgcolor: T.surface, borderColor: `${T.ink} !important`, boxShadow: `inset 0 0 0 1px ${T.ink}` } } as const;

/** One row per option (colour, size, ...); impossible values are disabled, sold-out ones struck. */
export function VariantPicker({ options, selection, stateOf, onChoose, photoOf }: Readonly<VariantPickerProps>) {
  const { t } = useStoreT();
  const baseId = useId();
  return (
    <Stack spacing={1.5}>
      {options.map((option, index) => {
        const labelId = `${baseId}-option-${index}`;
        const photos = isColour(option.name) && option.values.every((value) => photoOf(option.name, value) !== '');
        return (
          <Stack key={option.name} spacing="12px">
            <Typography sx={{ color: T.muted }}>
              <Box component="span" id={labelId} sx={{ fontWeight: 600, color: T.ink }}>
                {option.name}
              </Box>
              {photos ? ` ${selection[option.name]}` : null}
            </Typography>
            <ToggleButtonGroup
              exclusive
              value={selection[option.name] ?? null}
              onChange={(_event, value: string | null) => {
                if (value) onChoose(option.name, value);
              }}
              aria-labelledby={labelId}
              sx={{ flexWrap: 'wrap', gap: '10px', '& .MuiToggleButtonGroup-grouped': { borderRadius: `${T.radius.pill}px !important`, ml: '0 !important', borderLeftWidth: '1px !important', borderLeftColor: T.inputBorder } }}
            >
              {option.values.map((value) => {
                const state = stateOf(option.name, value);
                const soldOut = state === 'out-of-stock';
                return (
                  <ToggleButton
                    key={value}
                    value={value}
                    disabled={state === 'impossible'}
                    aria-label={soldOut ? t('ecommStore.product.valueSoldOut', { vars: { value } }) : value}
                    sx={photos ? { ...VALUE_SX, ...SWATCH_SX, opacity: soldOut ? 0.45 : 1 } : { ...VALUE_SX, textDecoration: soldOut ? 'line-through' : 'none' }}
                  >
                    {photos ? <StoreImage src={photoOf(option.name, value)} alt="" width={60} height={60} /> : value}
                  </ToggleButton>
                );
              })}
            </ToggleButtonGroup>
          </Stack>
        );
      })}
    </Stack>
  );
}
