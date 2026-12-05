import { Box, ButtonBase, Typography } from '@mui/material';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { categoryTileName } from '@duncit/utils';
import { renderSuperCategoryMark } from '../../../../components/app-header/superCategoryIcon';
import { useTranslation } from '../../../../i18n/useTranslation';
import { popIn } from '../motion';
import type { CreatePodHostCategory } from '../create-pod.types';

const ICON_SIZE = 22;
const CIRCLE = 36;

interface Props {
  category: CreatePodHostCategory;
  /** The admin-set icon to draw — already its dark-mode or on-accent copy where
   * the admin uploaded one (useCategoryDarkIcons); empty = a generic mark. */
  icon: string;
  selected: boolean;
  /** Clubs this sub-category has where the pod would run; none disables the chip. */
  clubCount: number;
  testId: string;
  onPick: () => void;
}

/** One sub-category the host may run the pod in, as a pill in the Home
 * standard: its line icon in a soft circle, its name and how many clubs it has.
 * Picked = the accent fill (icon and text turn to the accent's own ink) with a
 * check that pops in. A chip with no club here keeps full-contrast text on a
 * dashed outline instead of fading, so "No clubs here yet" stays readable
 * (WCAG 1.4.3). Native twin: steps/CategoryTile. */
export default function CategoryTile({ category, icon, selected, clubCount, testId, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const empty = clubCount === 0;
  const name = categoryTileName(category);
  const caption = empty ? t('mweb.createPod.categoryNoClubs') : t('mweb.createPod.categoryClubs', { count: clubCount });
  return (
    <ButtonBase
      data-testid={testId}
      role="radio"
      aria-checked={selected}
      aria-label={`${name}, ${caption}`}
      disabled={empty}
      onClick={onPick}
      sx={(theme) => ({
        flexShrink: 0,
        minHeight: 52,
        pl: 0.75,
        pr: selected ? 1 : 2,
        gap: 1,
        borderRadius: 999,
        border: '1px solid',
        borderStyle: empty ? 'dashed' : 'solid',
        borderColor: selected ? 'primary.main' : 'var(--duncit-card-border)',
        bgcolor: selected ? 'primary.main' : 'background.paper',
        color: selected ? 'primary.contrastText' : 'text.primary',
        display: 'flex',
        alignItems: 'center',
        textAlign: 'left',
        transition: theme.transitions.create(['background-color', 'border-color', 'color', 'transform'], {
          duration: theme.transitions.duration.short,
        }),
        '&:hover': { bgcolor: selected ? 'primary.dark' : 'action.hover' },
        '&:active': { transform: 'scale(0.97)' },
        '&.Mui-focusVisible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        '&.Mui-disabled': { bgcolor: 'transparent', color: 'text.secondary' },
      })}
    >
      <Box
        aria-hidden
        sx={{
          width: CIRCLE,
          height: CIRCLE,
          flexShrink: 0,
          borderRadius: '50%',
          bgcolor: selected ? 'transparent' : 'action.hover',
          display: 'grid',
          placeItems: 'center',
          opacity: empty ? 0.6 : 1,
          '& img': { width: ICON_SIZE, height: ICON_SIZE, objectFit: 'contain', borderRadius: 0 },
        }}
      >
        {renderSuperCategoryMark(icon, ICON_SIZE) ?? <CategoryOutlinedIcon sx={{ fontSize: ICON_SIZE }} />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.25, color: 'inherit' }}>
          {name}
        </Typography>
        <Typography noWrap variant="caption" sx={{ lineHeight: 1.25, display: 'block', color: selected ? 'inherit' : 'text.secondary' }}>
          {caption}
        </Typography>
      </Box>
      {selected && (
        <CheckCircleRoundedIcon
          aria-hidden
          data-testid={`${testId}-check`}
          sx={(theme) => ({ fontSize: 20, ml: 0.25, animation: `${popIn} ${theme.transitions.duration.complex}ms ease-out` })}
        />
      )}
    </ButtonBase>
  );
}
