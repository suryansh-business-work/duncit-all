import { useState } from 'react';
import { Box, Chip, Stack } from '@mui/material';
import { ALL_VENUE_FLOORS, venueTablesOnFloor } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useMinuteNow } from '../common/useMinuteNow';
import StatusCounts from './StatusCounts';
import TableCard from './TableCard';
import type { FloorTable } from './tables.documents';

interface Props {
  floors: readonly string[];
  tables: readonly FloorTable[];
  monitoringOn: boolean;
}

/** The floor chips (when there is more than one floor) and the counts by status over the tables of the picked one. */
export default function FloorPlan({ floors, tables, monitoringOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const now = useMinuteNow();
  const [floor, setFloor] = useState(ALL_VENUE_FLOORS);
  const shown = venueTablesOnFloor(tables, floor);
  const chips = [{ value: ALL_VENUE_FLOORS, label: t('venueSmartFloor.tables.allFloors') }, ...floors.map((value) => ({ value, label: value }))];
  return (
    <Stack spacing={2}>
      {floors.length > 1 ? (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }} role="group" aria-label={t('venueSmartFloor.tables.floors')}>
          {chips.map((chip) => (
            <Chip
              key={chip.value || 'all'}
              label={chip.label}
              color={chip.value === floor ? 'primary' : 'default'}
              variant={chip.value === floor ? 'filled' : 'outlined'}
              aria-pressed={chip.value === floor}
              onClick={() => setFloor(chip.value)}
              data-testid={`floor-chip-${chip.value || 'all'}`}
            />
          ))}
        </Stack>
      ) : null}
      <StatusCounts tables={shown} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' } }}>
        {shown.map((table) => (
          <TableCard key={table.id} table={table} now={now} monitoringOn={monitoringOn} />
        ))}
      </Box>
    </Stack>
  );
}
