import { Box, ButtonBase, Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

export type Option = readonly [string, string];

interface Props {
  options: readonly Option[];
  value: string;
  onSelect: (value: string) => void;
  label: string;
}

/** One swipeable row of super categories; the picked one is filled with ink. */
export default function ShopCategorySlider({ options, value, onSelect, label }: Readonly<Props>) {
  return (
    <Box
      data-testid="shop-category-pills"
      role="group"
      aria-label={label}
      sx={{
        overflowX: 'auto',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
        pt: 1.75,
        px: `${spacing.screen}px`,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ width: 'max-content' }}>
        {options.map(([id, name]) => {
          const selected = value === id;
          return (
            <ButtonBase
              key={id || 'all'}
              data-testid={`shop-super-${id || 'all'}`}
              aria-pressed={selected}
              onClick={() => onSelect(id)}
              sx={{
                height: 36,
                px: 2,
                borderRadius: 999,
                border: 1,
                borderColor: selected ? 'text.primary' : 'divider',
                bgcolor: selected ? 'text.primary' : 'background.paper',
                color: selected ? 'background.paper' : 'text.primary',
                fontSize: 14,
                fontWeight: 700,
                fontFamily: 'inherit',
              }}
            >
              {name}
            </ButtonBase>
          );
        })}
      </Stack>
    </Box>
  );
}
