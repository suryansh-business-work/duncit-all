import { useTheme } from '@mui/material/styles';
import { framePolygonBounds, type VenueFramePoint } from '@duncit/utils';

export interface DrawnZone {
  table_id: string;
  label: string;
  polygon: VenueFramePoint[];
}

/** The table boxes on the picture, the picked table's in the theme's main colour, each with its table's name. */
export default function ZoneShapes({ zones, selected }: Readonly<{ zones: readonly DrawnZone[]; selected: string }>) {
  const { palette } = useTheme();
  return (
    <>
      {zones.map((zone) => {
        const box = framePolygonBounds(zone.polygon);
        const color = zone.table_id === selected ? palette.primary.main : palette.text.secondary;
        return (
          <g key={zone.table_id} data-testid={`zone-${zone.table_id}`}>
            <rect x={box.x} y={box.y} width={box.width} height={box.height} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
            <text x={box.x + 0.01} y={box.y + 0.05} fontSize={0.04} fill={color}>
              {zone.label}
            </text>
          </g>
        );
      })}
    </>
  );
}
