import Svg, { Rect } from 'react-native-svg';
import { framePolygonBounds } from '@duncit/utils';
import type { Track } from '@duncit/venue-vision';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { CanvasSize } from '@/venueSmart/cameras/FrameCanvas';
import { LineDrawing } from '@/venueSmart/cameras/LineDrawing';
import type { RuntimeCamera } from '../pipeline/cameraConfig';

interface Props {
  size: CanvasSize;
  camera: RuntimeCamera;
  tracks: readonly Track[];
  occupied: readonly string[];
}

/**
 * What the counting sees, over the live picture: the door line with its
 * inside, each table's box (strong while the table is in use) and a box
 * around every person tracked now. Drawn only on this phone.
 */
export function CountingOverlay({ size, camera, tracks, occupied }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const { primary, muted, accent } = useThemeColors();
  const line = camera.counting_line;
  return (
    <>
      {line ? (
        <LineDrawing
          size={size}
          from={{ x: line.x1, y: line.y1 }}
          to={{ x: line.x2, y: line.y2 }}
          inside={line.in_side}
          insideLabel={t('venueSmartCameras.cameras.line.inside')}
        />
      ) : null}
      <Svg
        testID="venue-smart-runtime-overlay"
        width={size.width}
        height={size.height}
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        {camera.table_zones.map((zone) => {
          const box = framePolygonBounds(zone.polygon);
          const inUse = occupied.includes(zone.table_id);
          const state = inUse ? '-in-use' : '';
          return (
            <Rect
              key={zone.table_id}
              testID={`venue-smart-runtime-zone-${zone.table_id}${state}`}
              x={box.x * size.width}
              y={box.y * size.height}
              width={box.width * size.width}
              height={box.height * size.height}
              stroke={inUse ? primary : muted}
              strokeWidth={3}
              fill="none"
              rx={6}
            />
          );
        })}
        {tracks.map((track) => (
          <Rect
            key={track.id}
            testID={`venue-smart-runtime-track-${track.id}`}
            x={track.box.x1 * size.width}
            y={track.box.y1 * size.height}
            width={(track.box.x2 - track.box.x1) * size.width}
            height={(track.box.y2 - track.box.y1) * size.height}
            stroke={accent}
            strokeWidth={2}
            fill="none"
          />
        ))}
      </Svg>
    </>
  );
}
