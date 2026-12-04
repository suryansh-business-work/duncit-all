import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { MAP_LAYERS, type MapLayer } from './mapStyles';

const LAYER_KEY: Record<MapLayer, string> = {
  theme: 'discoverNearby.layer.theme',
  light: 'discoverNearby.layer.light',
  contrast: 'discoverNearby.layer.contrast',
};

/**
 * The map style, inside the filter dialog rather than over the map, and
 * applied at once — it filters nothing. Native twin: the sheet's PillTabs.
 */
export default function NearbyMapStyle({ layer, onLayer }: Readonly<{ layer: MapLayer; onLayer: (layer: MapLayer) => void }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} sx={{ mb: 2.5 }}>
      <Typography id="nearby-map-style" variant="subtitle2">
        {t('discoverNearby.layer.label')}
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={layer}
        onChange={(_, next: MapLayer | null) => next && onLayer(next)}
        aria-labelledby="nearby-map-style"
      >
        {MAP_LAYERS.map((id) => (
          <ToggleButton key={id} value={id} data-testid={`nearby-layer-${id}`} sx={{ textTransform: 'none' }}>
            {t(LAYER_KEY[id])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}
