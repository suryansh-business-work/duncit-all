import { Box, Slider, Tooltip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { asDuration } from '../../common/format';

export interface TimelineMarker {
  id: string;
  at: number;
  /** ERROR, NETWORK, PERFORMANCE or FRUSTRATION. */
  kind: string;
  label: string;
}

const MARKER_COLOR: Record<string, string> = {
  ERROR: 'error.main',
  NETWORK: 'warning.main',
  PERFORMANCE: 'info.main',
  FRUSTRATION: 'secondary.main',
};

export const MARKER_LABEL: Record<string, string> = {
  ERROR: 'analytics.clickstream.replay.markerError',
  NETWORK: 'analytics.clickstream.replay.markerNetwork',
  PERFORMANCE: 'analytics.clickstream.replay.markerPerformance',
  FRUSTRATION: 'analytics.clickstream.replay.markerFrustration',
};

interface Props {
  at: number;
  duration: number;
  markers: readonly TimelineMarker[];
  onSeek: (at: number) => void;
}

/** The scrubber, with the session's errors, slow calls, slow screens and frustration marked along it. */
export default function ReplayTimeline({ at, duration, markers, onSeek }: Readonly<Props>) {
  const { t } = useTranslation();
  const share = (value: number) => (duration > 0 ? (value / duration) * 100 : 0);
  return (
    <Box sx={{ position: 'relative', pt: 2 }} data-testid="clickstream-replay-timeline">
      <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: (theme) => theme.spacing(1.5) }} aria-hidden={markers.length === 0}>
        {markers.map((marker) => (
          <Tooltip key={marker.id} title={`${t(MARKER_LABEL[marker.kind] ?? marker.kind)} · ${marker.label} · ${asDuration(marker.at)}`}>
            <Box
              component="button"
              type="button"
              onClick={() => onSeek(marker.at)}
              aria-label={`${t(MARKER_LABEL[marker.kind] ?? marker.kind)} ${asDuration(marker.at)}`}
              data-testid={`clickstream-marker-${marker.kind}`}
              sx={{
                position: 'absolute',
                left: `${share(marker.at)}%`,
                transform: 'translateX(-50%)',
                width: (theme) => theme.spacing(1.25),
                height: (theme) => theme.spacing(1.25),
                p: 0,
                border: 0,
                borderRadius: '50%',
                cursor: 'pointer',
                bgcolor: MARKER_COLOR[marker.kind] ?? 'text.secondary',
                '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineStyle: 'solid', outlineOffset: 2 },
              }}
            />
          </Tooltip>
        ))}
      </Box>
      <Slider
        value={Math.min(at, duration)}
        min={0}
        max={Math.max(duration, 1)}
        step={100}
        onChange={(_event, value) => onSeek(Array.isArray(value) ? value[0] : value)}
        aria-label={t('analytics.clickstream.replay.scrub')}
        valueLabelDisplay="auto"
        valueLabelFormat={(value) => asDuration(value)}
        getAriaValueText={(value) => asDuration(value)}
      />
    </Box>
  );
}
