import { Box, ButtonBase, Typography } from '@mui/material';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import { categoryTileName, hostCategoryKeyOf } from '@duncit/utils';
import { renderSuperCategoryMark } from '../../../components/app-header/superCategoryIcon';
import { useCategoryTileIcon } from '../../../hooks/useCategoryDarkIcons';
import { SURFACE_SX } from '../../../theme';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod/create-pod.types';

const ICON_SIZE = 22;

interface Props {
  categories: readonly CreatePodHostCategory[];
  categoryIcons: CreatePodCategoryIcon[];
  onPick: (categoryKey: string) => void;
}

/** The host's categories as tiles, three to a row, each with its admin-set
 * icon. Native twin: StartCategoryGrid. */
export default function StartCategoryGrid({ categories, categoryIcons, onPick }: Readonly<Props>) {
  const tileIcon = useCategoryTileIcon(categoryIcons);
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25 }}>
      {categories.map((category) => {
        const key = hostCategoryKeyOf(category);
        return (
          <ButtonBase
            key={key}
            data-testid={`create-pod-start-category-${key}`}
            onClick={() => onPick(key)}
            sx={{ ...SURFACE_SX, flexDirection: 'column', gap: 0.5, px: 0.5, py: 1, minHeight: 88 }}
          >
            <Box
              aria-hidden
              sx={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                bgcolor: 'action.hover',
                color: 'primary.main',
                display: 'grid',
                placeItems: 'center',
                '& img': { width: ICON_SIZE, height: ICON_SIZE, objectFit: 'contain' },
              }}
            >
              {renderSuperCategoryMark(tileIcon(category, false), ICON_SIZE) ?? (
                <CategoryOutlinedIcon sx={{ fontSize: ICON_SIZE }} />
              )}
            </Box>
            <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'center', overflowWrap: 'anywhere' }}>
              {categoryTileName(category)}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
