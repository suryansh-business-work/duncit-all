import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Chip, List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { venueCameraKindLabelKey, venueCameraPurposeLabelKey, venueCameraShownStatus, VENUE_CAMERA_STATUS_COPY, type VenueSmartFlagKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread, useSmartHost } from '../common/host';
import AddCameraDialog from './AddCameraDialog';
import { CAMERA_STATUS_TONE } from './cameraCopy';
import LiveCard from './live/LiveCard';
import LiveModeCard from './live/LiveModeCard';
import { WEB_CAMERAS } from './cameras.documents';

interface Props {
  venueId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
}

/** The picked venue's live view, then its cameras, each with what it watches, its kind and how it is doing, "Add a camera", and who carries the live picture. */
export default function CamerasBoard({ venueId, isOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const [adding, setAdding] = useState(false);
  /** Counts the changes of the live mode, so the live view starts again with the new one. */
  const [modeChanges, setModeChanges] = useState(0);
  const { data, error, refetch } = useQuery(WEB_CAMERAS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const sources = data?.venueCameraSources.sources;
  return (
    <Stack spacing={2}>
      {sources ? <LiveCard key={modeChanges} cameras={sources} /> : null}
      <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={{ alignSelf: 'flex-start' }} data-testid="cameras-add">
        {t('venueSmartCameras.cameras.add.title')}
      </DuncitButton>
      <LoadState loading={!sources} error={sources ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'cameras')} testId="cameras">
        {sources && sources.length > 0 ? (
          <List disablePadding data-testid="cameras-list">
            {sources.map((camera) => (
              <ListItemButton key={camera.id} onClick={() => onNavigate({ to: 'camera', id: camera.id })} data-testid={`camera-${camera.id}`}>
                <ListItemText primary={camera.name} secondary={`${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`} />
                <Chip size="small" color={CAMERA_STATUS_TONE[venueCameraShownStatus(camera)]} label={t(VENUE_CAMERA_STATUS_COPY[venueCameraShownStatus(camera)].labelKey)} />
              </ListItemButton>
            ))}
          </List>
        ) : (
          <Alert severity="info" data-testid="cameras-empty">
            <Typography sx={{ fontWeight: 700 }}>{t('venueSmartCameras.cameras.emptyTitle')}</Typography>
            {t('venueSmartCameras.cameras.emptyHint')}
          </Alert>
        )}
      </LoadState>
      {sources && sources.length > 0 ? <LiveModeCard venueId={venueId} onChanged={() => setModeChanges((count) => count + 1)} /> : null}
      {adding ? <AddCameraDialog venueId={venueId} isOn={isOn} onClose={() => setAdding(false)} onAdded={reread(refetch, 'cameras')} /> : null}
    </Stack>
  );
}
