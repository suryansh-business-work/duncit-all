import { List, ListItem, ListItemButton, ListItemText, Typography } from '@mui/material';
import type { SimulatorMarker } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { clock } from '../shared/format';

interface Props {
  markers: readonly SimulatorMarker[];
  onSeek: (ms: number) => void;
}

/** The chapters of a recording. Pressing one moves the player there. */
export default function MarkerList({ markers, onSeek }: Readonly<Props>) {
  const { t } = useTranslation();
  if (markers.length === 0) return null;
  return (
    <>
      <Typography variant="subtitle2" component="h3">
        {t('simulatorStudio.recordings.markers')}
      </Typography>
      <List dense disablePadding aria-label={t('simulatorStudio.recordings.markers')}>
        {markers.map((marker) => (
          <ListItem key={`${marker.at_ms}-${marker.label}`} disablePadding>
            <ListItemButton onClick={() => onSeek(marker.at_ms)}>
              <ListItemText primary={marker.label} secondary={clock(marker.at_ms)} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </>
  );
}
