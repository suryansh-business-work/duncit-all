import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Chip, List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { venueCameraKindLabelKey, venueCameraPurposeLabelKey, VENUE_CAMERA_STATUS_COPY, type VenueSmartFlagKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread, useSmartHost } from '../common/host';
import AddCameraDialog from './AddCameraDialog';
import { CAMERA_STATUS_TONE } from './cameraCopy';
import { WEB_CAMERAS } from './cameras.documents';

interface Props {
  venueId: string;
  isOn: (flag: VenueSmartFlagKey) => boolean;
}

/** The picked venue's cameras: each with what it watches, its kind and how it is doing, and "Add a camera". */
export default function CamerasBoard({ venueId, isOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const [adding, setAdding] = useState(false);
  const { data, error, refetch } = useQuery(WEB_CAMERAS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const sources = data?.venueCameraSources.sources;
  return (
    <Stack spacing={2}>
      <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={{ alignSelf: 'flex-start' }} data-testid="cameras-add">
        {t('venueSmartCameras.cameras.add.title')}
      </DuncitButton>
      <LoadState loading={!sources} error={sources ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'cameras')} testId="cameras">
        {sources && sources.length > 0 ? (
          <List disablePadding data-testid="cameras-list">
            {sources.map((camera) => (
              <ListItemButton key={camera.id} onClick={() => onNavigate({ to: 'camera', id: camera.id })} data-testid={`camera-${camera.id}`}>
                <ListItemText primary={camera.name} secondary={`${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`} />
                <Chip size="small" color={CAMERA_STATUS_TONE[camera.status]} label={t(VENUE_CAMERA_STATUS_COPY[camera.status].labelKey)} />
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
      {adding ? <AddCameraDialog venueId={venueId} isOn={isOn} onClose={() => setAdding(false)} onAdded={reread(refetch, 'cameras')} /> : null}
    </Stack>
  );
}
