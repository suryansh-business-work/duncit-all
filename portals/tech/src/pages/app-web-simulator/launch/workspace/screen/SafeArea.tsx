import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import type { Viewport } from '../live/input';
import { SIMULATOR_SAFE_AREA } from '../queries';

interface Props {
  deviceId: string;
  viewport: Viewport;
}

const share = (size: number, viewport: Viewport): string => `${(size / viewport.height) * 100}%`;

/** Where the device's notch and home bar would be. Drawn over the picture, never part of it. */
export default function SafeArea({ deviceId, viewport }: Readonly<Props>) {
  const { data } = useQuery(SIMULATOR_SAFE_AREA, { variables: { id: deviceId } });
  if (!data) return null;
  const { safe_area_top: top, safe_area_bottom: bottom } = data.simulatorDevice;
  const band = { position: 'absolute', left: 0, right: 0, bgcolor: 'warning.main', opacity: 0.35, pointerEvents: 'none' } as const;
  return (
    <>
      <Box aria-hidden data-testid="simulator-safe-top" sx={{ ...band, top: 0, height: share(top, viewport) }} />
      <Box aria-hidden data-testid="simulator-safe-bottom" sx={{ ...band, bottom: 0, height: share(bottom, viewport) }} />
    </>
  );
}
