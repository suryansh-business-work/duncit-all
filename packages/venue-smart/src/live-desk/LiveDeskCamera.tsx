import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { firstLiveCamera } from '@duncit/utils';
import { WEB_CAMERAS } from '../cameras/cameras.documents';
import LiveCard from '../cameras/live/LiveCard';
import { useFloorCopy } from '../common/copy';
import { useReread, useSmartHost } from '../common/host';
import LoadState from '../common/LoadState';

/** The venue's live camera, with a choice of the others; or one line on adding a camera when none runs. */
export default function LiveDeskCamera({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const { data, error, refetch } = useQuery(WEB_CAMERAS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const sources = data?.venueCameraSources.sources;
  return (
    <LoadState loading={!sources} error={sources ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'liveDesk.cameras')} testId="live-camera">
      {sources && firstLiveCamera(sources) ? (
        <LiveCard cameras={sources} />
      ) : (
        <Alert
          severity="info"
          data-testid="live-camera-empty"
          action={
            <DuncitButton size="small" color="inherit" onClick={() => onNavigate({ to: 'cameras' })} data-testid="live-camera-open">
              {t('venueSmartWebFloor.liveDesk.camera.open')}
            </DuncitButton>
          }
        >
          <Stack>
            <Typography sx={{ fontWeight: 700 }}>{t('venueSmartWebFloor.liveDesk.camera.emptyTitle')}</Typography>
            {t('venueSmartWebFloor.liveDesk.camera.emptyHint')}
          </Stack>
        </Alert>
      )}
    </LoadState>
  );
}
