import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { StrategicType } from '@duncit/gql-types';
import { typeColor } from './mapColors';

export interface ConnectionLine {
  id: string;
  type: StrategicType;
  x: number;
  y: number;
  selected: boolean;
  /** Written at the middle of the line. */
  distance: string;
}

/** Straight lines from the research centre. Drawn for the eye only: each pin's own name says the same distance. */
export default function ConnectionLines({ from, lines }: Readonly<{ from: { x: number; y: number }; lines: readonly ConnectionLine[] }>) {
  const theme = useTheme();
  return (
    <Box component="svg" aria-hidden="true" width={1} height={1} sx={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
      {lines.map((line) => (
        <line
          key={line.id}
          data-testid={`strategic-line-${line.id}`}
          x1={from.x}
          y1={from.y}
          x2={line.x}
          y2={line.y}
          stroke={typeColor(theme, line.type).main}
          strokeWidth={line.selected ? 3 : 1}
          strokeOpacity={line.selected ? 1 : 0.35}
        />
      ))}
      {lines
        .filter((line) => line.selected)
        .map((line) => (
          <text
            key={line.id}
            data-testid={`strategic-line-label-${line.id}`}
            x={(from.x + line.x) / 2}
            y={(from.y + line.y) / 2}
            textAnchor="middle"
            dy={-6}
            fill={theme.palette.common.black}
            stroke={theme.palette.common.white}
            strokeWidth={4}
            paintOrder="stroke"
            fontSize={theme.typography.body2.fontSize}
            fontWeight={theme.typography.fontWeightBold}
          >
            {line.distance}
          </text>
        ))}
    </Box>
  );
}
