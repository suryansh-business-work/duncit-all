import { useNavigate } from 'react-router';
import { Box, ButtonBase, Typography } from '@mui/material';
import { openPod } from '../../lib/open-pod';
import { usePodCardText } from '../../hooks/usePodCardText';
import { useTranslation } from '../../i18n/useTranslation';
import PodThumb from '../home-page/PodThumb';
import type { NearbyPodData, NearbyPodsData } from './queries';

const CARD_WIDTH = 280;
const THUMB_WIDTH = 96;

function StripCard({ pod, distanceKm }: Readonly<{ pod: NearbyPodData; distanceKm: number }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const text = usePodCardText(pod);
  const distance = t('discoverNearby.distance', { vars: { distance: String(distanceKm) } });
  return (
    <ButtonBase
      onClick={() => openPod(navigate, pod)}
      aria-label={`${text.label}, ${distance}`}
      data-testid={`nearby-strip-${pod.id}`}
      sx={(theme) => ({
        width: CARD_WIDTH,
        p: 1,
        gap: 1.25,
        borderRadius: 2,
        bgcolor: 'background.paper',
        justifyContent: 'flex-start',
        textAlign: 'left',
        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
      })}
    >
      <PodThumb pod={pod} width={THUMB_WIDTH} radius={10} />
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
          {pod.pod_title}
        </Typography>
        <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>
          {`${text.day} ${text.month} · ${text.timeText}`}
        </Typography>
        <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>
          {`${distance} · ${text.priceText}`}
        </Typography>
      </Box>
    </ButtonBase>
  );
}

/** The pods the search found, under the map, nearest first; a card opens its pod. Native twin: NearbyPodStrip. */
export default function NearbyPodStrip({ rows }: Readonly<{ rows: NearbyPodsData['nearbyPods'] }>) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <Box
      component="ul"
      aria-label={t('discoverNearby.podList')}
      data-testid="nearby-strip"
      sx={{ display: 'flex', gap: 1.25, m: 0, p: 1.25, listStyle: 'none', overflowX: 'auto', scrollSnapType: 'x mandatory', flexShrink: 0 }}
    >
      {rows.map((row) => (
        <Box component="li" key={row.pod.id} sx={{ flex: '0 0 auto', scrollSnapAlign: 'start' }}>
          <StripCard pod={row.pod} distanceKm={row.distance_km} />
        </Box>
      ))}
    </Box>
  );
}
