import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Chip } from '@mui/material';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import { useTranslation } from '@duncit/app-settings';
import { crmIsTerminalCallStatus, crmToCallStatus } from '@duncit/utils';
import { VOBIZ_LIVE_CALL_STATUS } from '../queries';

/** How often a live call's status is read again from Vobiz. */
export const LIVE_POLL_MS = 5000;

interface Props {
  /** The call's Vobiz CallUUID; '' for a call Vobiz never placed. */
  uuid: string;
  /** The CRM log's status: only a call not over yet is asked about. */
  status: string;
}

/**
 * Vobiz's own word on a call that is still going (ringing, in-progress…),
 * re-read every few seconds. Vobiz answers null once the call is over, which
 * stops the polling and hides the chip.
 */
export default function CallLiveStatus({ uuid, status }: Readonly<Props>) {
  const { t } = useTranslation();
  const known = crmToCallStatus(status);
  const active = Boolean(uuid) && known !== null && !crmIsTerminalCallStatus(known);
  const { data, stopPolling } = useQuery(VOBIZ_LIVE_CALL_STATUS, {
    variables: { call_uuid: uuid },
    skip: !active,
    fetchPolicy: 'network-only',
    pollInterval: LIVE_POLL_MS,
  });
  const live = active ? data?.vobizLiveCallStatus : null;
  const over = active && data !== undefined && !data.vobizLiveCallStatus;
  // Vobiz answered that the call is over: stop asking.
  useEffect(() => {
    if (over) stopPolling();
  }, [over, stopPolling]);

  return (
    <Box role="status" aria-live="polite">
      {live ? (
        <Chip size="small" color="success" icon={<FiberManualRecordIcon />} label={t('tech.calls.liveStatus', { vars: { status: live } })} />
      ) : null}
    </Box>
  );
}
