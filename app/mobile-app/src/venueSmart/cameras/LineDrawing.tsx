import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { lineSideMarker, type VenueFramePoint as Point } from '@duncit/utils';

import type { VenueCountingLineSide } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';

import type { CanvasSize } from './FrameCanvas';

interface Props {
  size: CanvasSize;
  from: Point;
  to: Point;
  inside: VenueCountingLineSide;
  /** The word written on the inside, e.g. "Inside". */
  insideLabel: string;
}

/** The counting line over the picture: its two ends, and "Inside" written on the side that is in. */
export function LineDrawing({ size, from, to, inside, insideLabel }: Readonly<Props>) {
  const { primary, accent } = useThemeColors();
  const px = (point: Point) => ({ x: point.x * size.width, y: point.y * size.height });
  const a = px(from);
  const b = px(to);
  const mark = px(lineSideMarker(from, to, inside));
  return (
    <Svg testID="venue-smart-line-drawing" width={size.width} height={size.height}>
      <Line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={primary}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Circle cx={a.x} cy={a.y} r={8} fill={primary} />
      <Circle cx={b.x} cy={b.y} r={8} fill={primary} />
      <SvgText
        testID="venue-smart-line-inside"
        x={mark.x}
        y={mark.y}
        fill={accent}
        fontSize={14}
        fontWeight="700"
        textAnchor="middle"
      >
        {insideLabel}
      </SvgText>
    </Svg>
  );
}
