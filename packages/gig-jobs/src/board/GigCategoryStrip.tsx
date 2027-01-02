import { ButtonBase, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { gigCategoryShortTitle, type GigCategory } from '@duncit/utils';
import GigIconTile from '../GigIconTile';
import { AllCategoriesIcon, gigCategoryIcon } from '../gigIcons';

interface Props {
  categories: readonly GigCategory[];
  /** The picked category id, '' for all. */
  value: string;
  onChange: (categoryId: string) => void;
}

/** The categories as a row of picture tiles that scrolls sideways. Native twin: GigCategoryStrip. */
export default function GigCategoryStrip({ categories, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const all = t('gigJobs.board.allCategories');
  const tiles = [
    { id: '', name: all, short: all, icon: AllCategoriesIcon },
    ...categories.map((category) => ({
      id: category.id,
      name: category.title,
      short: gigCategoryShortTitle(category.title),
      icon: gigCategoryIcon(category.title),
    })),
  ];

  return (
    <Stack
      direction="row"
      spacing={1}
      role="group"
      aria-label={t('gigJobs.board.category')}
      data-testid="gig-filter-category"
      sx={{ overflowX: 'auto', py: 0.5 }}
    >
      {tiles.map((tile) => (
        <ButtonBase
          key={tile.id}
          focusRipple
          aria-pressed={value === tile.id}
          aria-label={tile.name}
          onClick={() => onChange(tile.id)}
          sx={{
            width: 72,
            flexShrink: 0,
            flexDirection: 'column',
            justifyContent: 'flex-start',
            gap: 0.5,
            borderRadius: 2,
            '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main', outlineStyle: 'solid' },
          }}
        >
          <GigIconTile icon={tile.icon} size={56} tone="surface" selected={value === tile.id} />
          {/* Two lines, so "All categories" is never cut short. */}
          <Typography
            variant="caption"
            sx={{
              maxWidth: '100%',
              fontWeight: 600,
              lineHeight: 1.25,
              textAlign: 'center',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              color: value === tile.id ? 'text.primary' : 'text.secondary',
            }}
          >
            {tile.short}
          </Typography>
        </ButtonBase>
      ))}
    </Stack>
  );
}
