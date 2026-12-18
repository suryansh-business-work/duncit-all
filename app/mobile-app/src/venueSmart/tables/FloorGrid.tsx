import { useState } from 'react';
import { XStack } from 'tamagui';
import { ALL_VENUE_FLOORS, venueTableCameraSaysOccupied, venueTablesOnFloor } from '@duncit/utils';

import { useMinuteNow } from '../shared/useMinuteNow';
import { FloorChips } from './FloorChips';
import { StatusCounts } from './StatusCounts';
import { TableCard } from './TableCard';
import type { FloorPlan } from './useVenueTables';

interface Props {
  plan: FloorPlan;
  /** TABLE_MONITORING is on: a camera's "occupied" shows on its table. */
  monitoringOn: boolean;
  onOpen: (id: string) => void;
}

/** The floor chips, how many tables are in each status, and the picked floor's cards, two to a row. */
export function FloorGrid({ plan, monitoringOn, onOpen }: Readonly<Props>) {
  const [picked, setPicked] = useState(ALL_VENUE_FLOORS);
  const now = useMinuteNow();
  // A floor that lost its last table falls back to every floor.
  const floor = plan.floors.includes(picked) ? picked : ALL_VENUE_FLOORS;
  const tables = venueTablesOnFloor(plan.tables, floor);
  return (
    <>
      <FloorChips floors={plan.floors} value={floor} onChange={setPicked} />
      <StatusCounts tables={tables} />
      <XStack testID="tables-grid" flexWrap="wrap" gap={12}>
        {tables.map((table) => (
          <TableCard
            key={table.id}
            table={table}
            now={now}
            cameraSaysOccupied={venueTableCameraSaysOccupied(table, monitoringOn)}
            onOpen={onOpen}
          />
        ))}
      </XStack>
    </>
  );
}
