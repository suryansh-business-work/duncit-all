import { Chip, Stack } from '@mui/material';
import { venueTableStatusCounts, venueTableStatusKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { dotStatusSx } from '../common/phone';
import { PHONE_STATUS_TONE, STATUS_TONE } from './statusTone';
import type { FloorTable } from './tables.documents';

/** How many of the shown tables are free, occupied, to clean and reserved, above the floor. */
export default function StatusCounts({ tables }: Readonly<{ tables: readonly FloorTable[] }>) {
  const { t } = useFloorCopy();
  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }} role="group" aria-label={t('venueSmartFloor.tables.counts')} data-testid="tables-counts">
      {venueTableStatusCounts(tables).map(({ status, count }) => (
        <Chip
          key={status}
          size="small"
          variant="outlined"
          color={STATUS_TONE[status]}
          sx={dotStatusSx(PHONE_STATUS_TONE[status])}
          label={t('venueSmartFloor.tables.count', { vars: { status: t(venueTableStatusKey(status)), count } })}
          data-testid={`tables-count-${status}`}
        />
      ))}
    </Stack>
  );
}
