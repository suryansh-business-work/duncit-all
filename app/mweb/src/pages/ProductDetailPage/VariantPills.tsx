import { ButtonBase, Stack } from '@mui/material';

/** What a variant pill reads from a product variant. */
export interface VariantChoice {
  id: string;
  option_label?: string | null;
  color?: string | null;
  size_label?: string | null;
}

export const variantName = (v: Omit<VariantChoice, 'id'>): string =>
  v.option_label || v.color || v.size_label || 'Variant';

interface Props {
  variants: VariantChoice[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

/** The product's variant chips — the picked one filled with ink; picking swaps
 * the shown price, stock and images. */
export default function VariantPills({ variants, selectedId, onSelect }: Readonly<Props>) {
  return (
    <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {variants.map((v) => {
        const selected = selectedId === v.id;
        return (
          <ButtonBase
            key={v.id}
            data-testid={`variant-${v.id}`}
            onClick={() => onSelect(v.id)}
            aria-pressed={selected}
            sx={{
              minWidth: 52,
              height: 44,
              px: 1.5,
              borderRadius: '12px',
              border: 1,
              borderColor: selected ? 'text.primary' : 'divider',
              bgcolor: selected ? 'text.primary' : 'background.paper',
              color: selected ? 'background.paper' : 'text.primary',
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            {variantName(v)}
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
