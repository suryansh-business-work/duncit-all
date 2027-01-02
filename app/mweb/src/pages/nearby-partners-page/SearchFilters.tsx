import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Chip, Slider, Stack, Typography } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { POD_REQUEST_MAX_RADIUS_KM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SEARCH_CATEGORIES } from './queries';
import type { NearbySearchState } from './useNearbySearch';

const CHIP_SX = { height: 36, minHeight: 36, fontWeight: 600 } as const;
/** The radius and category pills sit on the soft fill. */
const PILL_SX = { bgcolor: 'var(--duncit-soft)', px: 2 } as const;

interface Props {
  state: NearbySearchState;
}

/** Two pills: the radius (0–10 km) and the categories (several may be on; none = all), each set in its own sheet. */
export default function SearchFilters({ state }: Readonly<Props>) {
  const { t } = useTranslation();
  // The slider moves freely; the search only re-runs where the thumb is let go.
  const [dragKm, setDragKm] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'radius' | 'category' | null>(null);
  const shownKm = dragKm ?? state.radiusKm;
  const categoriesQuery = useQuery(SEARCH_CATEGORIES, { fetchPolicy: 'cache-first' });
  const selected = useMemo(() => new Set(state.categoryIds), [state.categoryIds]);
  const categories = useMemo(
    () => (categoriesQuery.data?.categories ?? []).filter((row) => row.is_active),
    [categoriesQuery.data]
  );
  const kmLabel = (km: number) => t('podRequests.radiusValue', { vars: { km } });

  const pickedName = categories.find((row) => selected.has(row.id))?.name;
  let categoryPill = t('podRequests.allCategories');
  if (selected.size === 1 && pickedName) categoryPill = pickedName;
  else if (selected.size > 0) categoryPill = `${t('podRequests.categoryLabel')} · ${selected.size}`;
  const close = () => setSheet(null);

  const toggle = (id: string) =>
    state.setCategoryIds(selected.has(id) ? state.categoryIds.filter((row) => row !== id) : [...state.categoryIds, id]);

  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }} data-testid="nearby-search-filters">
      <DuncitButton
        color="inherit"
        sx={PILL_SX}
        endIcon={<KeyboardArrowDownRoundedIcon />}
        aria-haspopup="dialog"
        onClick={() => setSheet('radius')}
        data-testid="nearby-radius-open"
      >
        {`${t('podRequests.radiusLabel')} ${kmLabel(state.radiusKm)}`}
      </DuncitButton>
      <DuncitButton
        color="inherit"
        sx={PILL_SX}
        endIcon={<KeyboardArrowDownRoundedIcon />}
        aria-haspopup="dialog"
        onClick={() => setSheet('category')}
        data-testid="nearby-category-open"
      >
        {categoryPill}
      </DuncitButton>
      <ResponsiveDialog
        open={sheet === 'radius'}
        onClose={close}
        title={t('podRequests.radiusLabel')}
        testId="nearby-radius-sheet"
      >
        <Typography id="nearby-radius-label" variant="h6" component="p" sx={{ textAlign: 'center', fontWeight: 700 }}>
          {kmLabel(shownKm)}
        </Typography>
        <Box sx={{ px: 1.5 }}>
        <Slider
          value={shownKm}
          min={0}
          max={POD_REQUEST_MAX_RADIUS_KM}
          step={0.5}
          marks
          valueLabelDisplay="auto"
          valueLabelFormat={kmLabel}
          getAriaValueText={kmLabel}
          aria-label={t('podRequests.radiusLabel')}
          onChange={(_, value) => setDragKm(Array.isArray(value) ? value[0] : value)}
          onChangeCommitted={(_, value) => {
            setDragKm(null);
            state.setRadiusKm(Array.isArray(value) ? value[0] : value);
          }}
          data-testid="nearby-radius"
        />
        </Box>
      </ResponsiveDialog>
      <ResponsiveDialog
        open={sheet === 'category'}
        onClose={close}
        title={t('podRequests.categoryLabel')}
        testId="nearby-category-sheet"
      >
        <Stack direction="row" useFlexGap role="group" aria-label={t('podRequests.categoryLabel')} sx={{ flexWrap: 'wrap', gap: 1 }}>
            <Chip
              label={t('podRequests.allCategories')}
              clickable
              color={selected.size === 0 ? 'primary' : 'default'}
              variant={selected.size === 0 ? 'filled' : 'outlined'}
              aria-pressed={selected.size === 0}
              onClick={() => state.setCategoryIds([])}
              sx={CHIP_SX}
              data-testid="nearby-category-all"
            />
            {categories.map((category) => (
              <Chip
                key={category.id}
                label={category.name}
                clickable
                color={selected.has(category.id) ? 'primary' : 'default'}
                variant={selected.has(category.id) ? 'filled' : 'outlined'}
                aria-pressed={selected.has(category.id)}
                onClick={() => toggle(category.id)}
                sx={CHIP_SX}
                data-testid={`nearby-category-${category.id}`}
              />
            ))}
        </Stack>
      </ResponsiveDialog>
    </Stack>
  );
}
