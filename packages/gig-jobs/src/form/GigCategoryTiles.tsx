import { Box, ButtonBase, Typography } from '@mui/material';
import { gigCategoryShortTitle, type GigCategory } from '@duncit/utils';
import { gigCategoryIcon } from '../gigIcons';

interface Props {
  categories: readonly GigCategory[];
  value: string;
  onChange: (categoryId: string) => void;
}

/** The categories as a three-across grid of picture tiles. */
export default function GigCategoryTiles({ categories, value, onChange }: Readonly<Props>) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
      {categories.map((category) => {
        const Icon = gigCategoryIcon(category.title);
        const selected = category.id === value;
        return (
          <ButtonBase
            key={category.id}
            focusRipple
            aria-pressed={selected}
            aria-label={category.title}
            onClick={() => onChange(category.id)}
            sx={{
              minWidth: 0,
              minHeight: 76,
              flexDirection: 'column',
              gap: 0.75,
              px: 0.5,
              borderRadius: 2,
              bgcolor: selected ? 'primary.main' : 'background.paper',
              color: selected ? 'primary.contrastText' : 'text.primary',
              '&.Mui-focusVisible': { outline: 2, outlineStyle: 'solid', outlineColor: 'primary.main', outlineOffset: 2 },
            }}
          >
            <Icon aria-hidden />
            <Typography variant="caption" noWrap sx={{ maxWidth: '100%', fontWeight: 600 }}>
              {gigCategoryShortTitle(category.title)}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
