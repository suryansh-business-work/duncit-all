import { Box, IconButton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TuneIcon from '@mui/icons-material/Tune';
import { useTranslation } from '../../i18n/useTranslation';
import { MAP_LAYERS, type MapLayer } from './mapStyles';

const LAYER_KEY: Record<MapLayer, string> = {
  theme: 'discoverNearby.layer.theme',
  light: 'discoverNearby.layer.light',
  contrast: 'discoverNearby.layer.contrast',
};

interface Props {
  /** "12 pods within 5 km", once there is an answer. */
  summary?: string;
  layer: MapLayer;
  onLayer: (layer: MapLayer) => void;
  onBack: () => void;
  onFilter: () => void;
}

/** Back, the title and what the map shows, the map style and the filter — one compact row over the map. */
export default function NearbyToolbar({ summary, layer, onLayer, onBack, onFilter }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} sx={{ px: 1.5, py: 1, bgcolor: 'background.default' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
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
      <ToggleButtonGroup
        exclusive
        size="small"
        value={layer}
        onChange={(_, next: MapLayer | null) => next && onLayer(next)}
        aria-label={t('discoverNearby.layer.label')}
        sx={{ alignSelf: 'flex-start' }}
      >
        {MAP_LAYERS.map((id) => (
          <ToggleButton key={id} value={id} data-testid={`nearby-layer-${id}`} sx={{ px: 1.5, textTransform: 'none' }}>
            {t(LAYER_KEY[id])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}
