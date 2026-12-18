import { useMutation } from '@apollo/client/react';
import { Alert, FormControlLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import type { VenueTableStatus } from '@duncit/gql-types';
import { fireAndForget } from '@duncit/logs';
import { VENUE_TABLE_STATUS_ORDER, venueTableStatusKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SET_TABLE_STATUS } from './tables.documents';

interface Props {
  tableId: string;
  status: VenueTableStatus;
  /** The new status went through: the page reads the table again. */
  onChanged: () => void;
}

/** Free, Occupied, Needs cleaning or Reserved: one pick sets it at once, then the page reads the table again. */
export default function StatusSwitcher({ tableId, status, onChanged }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { logger } = useSmartHost();
  const [setStatus] = useMutation(WEB_SET_TABLE_STATUS);
  const action = useSmartAction(t, 'venueSmartFloor.detail.statusFailed', 'setTableStatus');
  const headingId = `table-status-${tableId}`;
  const pick = async (next: VenueTableStatus) => {
    if (await action.run(() => setStatus({ variables: { id: tableId, status: next } }))) onChanged();
  };
  return (
    <Stack spacing={1} data-testid="table-status">
      <Typography variant="h6" component="h2" id={headingId}>
        {t('venueSmartFloor.detail.statusHeading')}
      </Typography>
      <RadioGroup row aria-labelledby={headingId} value={status}>
        {VENUE_TABLE_STATUS_ORDER.map((value) => (
          <FormControlLabel
            key={value}
            value={value}
            disabled={action.busy}
            control={<Radio onChange={() => fireAndForget(pick(value), logger, 'venue-smart', 'setTableStatus')} />}
            label={t(venueTableStatusKey(value))}
          />
        ))}
      </RadioGroup>
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="table-status-failed">
          {action.error}
        </Alert>
      ) : null}
    </Stack>
  );
}
