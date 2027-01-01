import type { ReactNode } from 'react';
import { Box, Chip, Stack } from '@mui/material';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import { renderSuperCategoryMark } from '../../components/app-header/superCategoryIcon';
import type { CategoryDarkIcons } from '../../hooks/useCategoryDarkIcons';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';
import HomeRail from './HomeRail';
import VibeTab from './VibeTab';
import type { IconLayout } from './VibeTab';

export interface VibeSub {
  id: string;
  name: string;
  icon?: string | null;
}
export interface VibeCategory {
  id: string;
  name: string;
  icon?: string | null;
  iconLayout?: IconLayout | null;
  subs: VibeSub[];
}

interface HomeVibeChipsProps {
  categories: VibeCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Admin-managed icon for the leading "All" chip (branding). */
  allIcon?: string | null;
  /** The dark-mode icons (useCategoryDarkIcons); without them every chip draws its `icon`. */
  darkIcons?: CategoryDarkIcons;
  /** Optional trailing slot above the chips (Home's filter now sits beside the search bar). */
  action?: ReactNode;
}

const NO_DARK_ICONS: CategoryDarkIcons = { of: () => undefined, all: () => undefined };

/** A category picture inside a tile: the admin's icons carry their own margin,
 * so the picture nearly fills the tile. A glyph has none. */
const PICTURE_SIZE = 56;
const GLYPH_SIZE = 32;
const isPicture = (icon?: string | null) => /^(https?:|data:|\/)/i.test(icon?.trim() ?? '');
const tileMark = (icon?: string | null) =>
  renderSuperCategoryMark(icon, isPicture(icon) ? PICTURE_SIZE : GLYPH_SIZE);
/** A sub-category pill's icon circle — smaller, to sit inside the 32px pill. */
const SUB_CIRCLE = 20;
const SUB_MARK_SIZE = 14;

interface VibeChipProps {
  testId: string;
  label: string;
  /** Admin-set sub-category icon (light or dark, as the caller picked); the pill stays label-only without one. */
  icon?: string | null;
  selected: boolean;
  onClick: () => void;
}

/** A compact pill: a sub-category in the second row, a category in the pinned bar. */
export function VibeChip({ testId, label, icon, selected, onClick }: Readonly<VibeChipProps>) {
  const restSx = selected
    ? null
    : { bgcolor: 'background.paper', border: '1px solid var(--duncit-card-border)', '&:hover': { bgcolor: 'action.hover' } };
  const mark = renderSuperCategoryMark(icon, SUB_MARK_SIZE);
  return (
    <Chip
      data-testid={testId}
      icon={
        mark ? (
          <Box
            component="span"
            data-testid={`${testId}-icon`}
            sx={{
              width: SUB_CIRCLE,
              height: SUB_CIRCLE,
              borderRadius: '50%',
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
              bgcolor: selected ? 'background.paper' : 'action.hover',
              color: 'text.primary',
              // An admin image fills the circle, as on the category chips (VibeTab).
              '& img': { width: '100%', height: '100%', objectFit: 'cover', borderRadius: 0 },
            }}
          >
            {mark}
          </Box>
        ) : undefined
      }
      label={label}
      clickable
      color={selected ? 'primary' : 'default'}
      variant="filled"
      onClick={onClick}
      sx={{ height: 32, minHeight: 32, px: 0.5, fontSize: 12.5, fontWeight: 600, borderRadius: 999, flex: '0 0 auto', ...restSx }}
    />
  );
}

/** The vibe row — top-level categories as icon tiles (with a leading "All");
 * the selected category's sub-categories appear as smaller pills directly
 * below. Native twin: HomeVibeChips. */
export default function HomeVibeChips({
  categories,
  selectedId,
  onSelect,
  allIcon,
  darkIcons = NO_DARK_ICONS,
  action,
}: Readonly<HomeVibeChipsProps>) {
  const { t } = useTranslation();
  const hasCategories = categories.length > 0;
  if (!hasCategories && !action) return null;

  const activeCategory =
    categories.find((c) => c.id === selectedId || c.subs.some((s) => s.id === selectedId)) ?? null;
  const subs = activeCategory?.subs ?? [];
  const allMark = tileMark(darkIcons.all(selectedId === '') ?? allIcon) ?? (
    <AppsRoundedIcon sx={{ fontSize: GLYPH_SIZE }} />
  );

  return (
    <Stack spacing={AIRY.title}>
      {action && <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>{action}</Box>}

      {hasCategories && (
        <HomeRail arrows={false}>
          <VibeTab
            testId="vibe-chip-all"
            label={t('mweb.home.vibeAll')}
            icon={allMark}
            selected={selectedId === ''}
            onClick={() => onSelect('')}
          />
          {categories.map((category) => {
            const selected = category.id === selectedId || category.subs.some((s) => s.id === selectedId);
            const mark = tileMark(darkIcons.of(category.id, selected) ?? category.icon) ?? (
              <CategoryOutlinedIcon sx={{ fontSize: GLYPH_SIZE }} />
            );
            const chipTestId = `vibe-chip-${category.id}`;
            return (
              <VibeTab
                key={category.id}
                testId={chipTestId}
                label={category.name}
                icon={mark}
                selected={selected}
                onClick={() => onSelect(category.id === selectedId ? '' : category.id)}
              />
            );
          })}
        </HomeRail>
      )}

      {hasCategories && activeCategory && subs.length > 0 && (
        <HomeRail gap={1}>
          <VibeChip
            testId={`vibe-sub-all-${activeCategory.id}`}
            label={t('mweb.home.vibeAllOf', { vars: { name: activeCategory.name } })}
            selected={selectedId === activeCategory.id}
            onClick={() => onSelect(activeCategory.id)}
          />
          {subs.map((sub) => (
            <VibeChip
              key={sub.id}
              testId={`vibe-sub-${sub.id}`}
              label={sub.name}
              icon={darkIcons.of(sub.id) ?? sub.icon}
              selected={selectedId === sub.id}
              onClick={() => onSelect(selectedId === sub.id ? activeCategory.id : sub.id)}
            />
          ))}
        </HomeRail>
      )}
    </Stack>
  );
}
