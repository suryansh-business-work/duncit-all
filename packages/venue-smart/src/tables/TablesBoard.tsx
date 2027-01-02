import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { SmartFlags } from '../common/flags';
import LoadState from '../common/LoadState';
import { useReread } from '../common/host';
import { onPhone } from '../common/phone';
import FloorPlan from './FloorPlan';
import StaffTasks from './StaffTasks';
import TableFormDialog from './TableFormDialog';
import { WEB_FLOOR_TABLES } from './tables.documents';

interface Props {
  venueId: string;
  isOn: SmartFlags['isOn'];
}

/**
 * The picked venue's floor plan: its heading with one "Add table", the guest
 * calls (while Staff tasks is on), then the tables by floor, or the state
 * standing in for them: switched off, failed, loading or empty.
 */
export default function TablesBoard({ venueId, isOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const [adding, setAdding] = useState(false);
  const { data, error, refetch } = useQuery(WEB_FLOOR_TABLES, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const plan = data?.venueTables;
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h6" component="h2" sx={onPhone({ typography: 'h5', fontWeight: 700 })}>
          {t('venueSmartFloor.tables.heading')}
        </Typography>
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={onPhone({ minHeight: 48, px: 3 })} data-testid="tables-add">
          {t('venueSmartFloor.tables.add')}
        </DuncitButton>
      </Stack>
      <LoadState loading={!plan} error={plan ? null : error} failedKey="venueSmartFloor.tables.loadFailed" onRetry={reread(refetch, 'tables')} testId="tables">
        {isOn(VENUE_SMART_FLAGS.STAFF_TASKS) ? <StaffTasks venueId={venueId} /> : null}
        {plan && plan.tables.length > 0 ? (
          <FloorPlan floors={plan.floors} tables={plan.tables} monitoringOn={isOn(VENUE_SMART_FLAGS.TABLE_MONITORING)} />
        ) : (
          <Alert severity="info" data-testid="tables-empty">
            <Typography sx={{ fontWeight: 700 }}>{t('venueSmartFloor.tables.emptyTitle')}</Typography>
            {t('venueSmartFloor.tables.emptyHint')}
          </Alert>
        )}
      </LoadState>
      {adding ? (
        <TableFormDialog
          venueId={venueId}
          table={null}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reread(refetch, 'reloadTables')();
          }}
        />
      ) : null}
    </Stack>
  );
}
