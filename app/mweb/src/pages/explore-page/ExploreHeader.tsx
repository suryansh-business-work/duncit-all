import { Badge, Stack } from '@mui/material';
import { MEDIA_SCRIM } from '@duncit/utils';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { DuncitIconButton } from '@duncit/buttons';
import type { ExploreFilters } from './exploreFilters';
import { useTranslation } from '../../i18n/useTranslation';

interface ExploreHeaderProps {
  filters: ExploreFilters;
  setFilters: (filters: ExploreFilters) => void;
  activeCount: number;
  onOpenFilters: () => void;
  onRefresh: () => void;
}

/** The dark translucent disc every control over the reel sits on — a black
 * scrim over media, legible on any frame in either theme. */
const HEADER_BTN_SX = {
  width: 40,
  height: 40,
  minHeight: 40,
  bgcolor: MEDIA_SCRIM.control,
  color: 'common.white',
  backdropFilter: 'blur(8px)',
  '&:hover': { bgcolor: MEDIA_SCRIM.text },
};

export default function ExploreHeader({
  activeCount,
  onOpenFilters,
  onRefresh,
}: Readonly<ExploreHeaderProps>) {
  const { t } = useTranslation();
  return (
    <Stack
      data-testid="explore-header"
      direction="row"
      spacing={1}
      sx={{ position: 'absolute', top: 12, left: 12, right: 12, zIndex: 3, alignItems: 'center' }}
    >
      <Stack direction="row" spacing={1} sx={{ flex: 1, justifyContent: 'flex-end' }}>
        <DuncitIconButton data-testid="explore-refresh" onClick={onRefresh} sx={HEADER_BTN_SX} aria-label={t('mweb.explore.refreshFeed')}>
          <RefreshRoundedIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton data-testid="explore-open-filters" onClick={onOpenFilters} sx={HEADER_BTN_SX} aria-label={t('mweb.explore.openFilters')}>
          <Badge badgeContent={activeCount} color="secondary" overlap="circular">
            <TuneRoundedIcon fontSize="small" />
          </Badge>
        </DuncitIconButton>
      </Stack>
    </Stack>
  );
}
