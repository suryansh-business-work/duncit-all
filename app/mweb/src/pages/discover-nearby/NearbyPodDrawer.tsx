import { useNavigate } from 'react-router';
import { Box, Drawer, IconButton, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import { DuncitButton } from '@duncit/buttons';
import type { NearbyPlace } from '@duncit/utils';
import PodCard from '../home-page/PodCard';
import { openPod } from '../../lib/open-pod';
import { useTranslation } from '../../i18n/useTranslation';
import type { NearbyPodData } from './queries';

/** Wide enough for the 268 px pod card with room either side; full width on a phone. */
const DRAWER_WIDTH = 360;

interface Props {
  place: NearbyPlace<NearbyPodData> | null;
  onClose: () => void;
}

/**
 * What a pin opens: a side drawer with the pod card of each pod on at that
 * place and a "View full pod" button under each, so the map stays where it
 * was until the member chooses to leave it.
 */
export default function NearbyPodDrawer({ place, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pods = place?.pods ?? [];

  return (
    <Drawer
      anchor="right"
      open={Boolean(place)}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: DRAWER_WIDTH }, bgcolor: 'background.default' } } }}
      data-testid="nearby-pod-drawer"
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, pt: 2, pb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t('discoverNearby.drawerTitle')}
          </Typography>
          {place && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('discoverNearby.distance', { vars: { distance: String(place.distance_km) } })}
            </Typography>
          )}
        </Box>
        <IconButton aria-label={t('discoverNearby.close')} onClick={onClose} data-testid="nearby-drawer-close">
          <CloseIcon />
        </IconButton>
      </Stack>
      <Stack spacing={2.5} sx={{ px: 2, pb: 3, alignItems: 'center', overflowY: 'auto' }}>
        {pods.map((pod) => (
          <Stack key={pod.id} spacing={1} sx={{ width: 'fit-content' }}>
            <PodCard pod={pod} hostName={pod.host_names?.join(', ')} onOpen={() => openPod(navigate, pod)} />
            <DuncitButton
              variant="contained"
              size="medium"
              startIcon={<OpenInFullIcon />}
              onClick={() => openPod(navigate, pod)}
              data-testid={`nearby-view-full-${pod.id}`}
              fullWidth
            >
              {t('discoverNearby.viewFull')}
            </DuncitButton>
          </Stack>
        ))}
      </Stack>
    </Drawer>
  );
}
