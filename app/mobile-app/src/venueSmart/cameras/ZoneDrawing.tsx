import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { framePolygonBounds, type VenueFramePoint as Point } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';

import type { CanvasSize } from './FrameCanvas';

export interface DrawnZone {
  table_id: string;
  label: string;
  polygon: readonly Point[];
}

/** Every table's box over the picture, the one being drawn in the strong colour, each with its table's label. */
export function ZoneDrawing({
  size,
  zones,
  selected,
}: Readonly<{ size: CanvasSize; zones: readonly DrawnZone[]; selected: string | null }>) {
  const { primary, muted } = useThemeColors();
  return (
    <Svg testID="venue-smart-zone-drawing" width={size.width} height={size.height}>
      {zones.map((zone) => {
        const box = framePolygonBounds(zone.polygon);
        const color = zone.table_id === selected ? primary : muted;
        return (
          <Rect
            key={zone.table_id}
            testID={`venue-smart-zone-${zone.table_id}`}
            x={box.x * size.width}
            y={box.y * size.height}
            width={box.width * size.width}
            height={box.height * size.height}
            stroke={color}
            strokeWidth={3}
            fill="none"
            rx={6}
          />
        );
      })}
      {zones.map((zone) => {
        const box = framePolygonBounds(zone.polygon);
        return (
          <SvgText
            key={`${zone.table_id}-label`}
            x={box.x * size.width + 8}
            y={box.y * size.height + 18}
            fill={zone.table_id === selected ? primary : muted}
            fontSize={13}
            fontWeight="700"
          >
            {zone.label}
          </SvgText>
        );
      })}
    </Svg>
  );
}
