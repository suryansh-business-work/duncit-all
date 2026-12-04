import { Box, IconButton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TuneIcon from '@mui/icons-material/Tune';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** "12 pods within 5 km", once there is an answer. */
  summary?: string;
  onBack: () => void;
  onFilter: () => void;
}

/** Back, the title and what the map shows, and the filter (distance, count, map style) — one compact row over the map. */
export default function NearbyToolbar({ summary, onBack, onFilter }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 1.5, py: 1, bgcolor: 'background.default' }}>
      <IconButton aria-label={t('discoverNearby.back')} onClick={onBack} data-testid="nearby-back">
        <ArrowBackIcon />
      </IconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h1" variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
          {t('discoverNearby.title')}
        </Typography>
        {summary && (
          <Typography variant="caption" aria-live="polite" sx={{ color: 'text.secondary' }} data-testid="nearby-summary">
            {summary}
          </Typography>
        )}
      </Box>
      <IconButton
        aria-label={t('discoverNearby.filterButton')}
        onClick={onFilter}
        data-testid="nearby-filter-open"
        sx={{ bgcolor: 'action.selected' }}
      >
        <TuneIcon />
      </IconButton>
    </Stack>
  );
}
