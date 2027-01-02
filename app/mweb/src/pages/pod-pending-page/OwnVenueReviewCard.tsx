import { useState } from 'react';
import { Alert, AlertTitle, Box, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import OwnVenueNextSteps from '../../components/host-request-toast/OwnVenueNextSteps';
import OwnVenueFixDialog from './OwnVenueFixDialog';
import type { PodPendingHostVenue } from './queries';

const STATES = {
  PENDING: { severity: 'info', title: 'mweb.hostVenue.pendingTitle', body: 'mweb.hostVenue.pendingBody' },
  REJECTED: { severity: 'error', title: 'mweb.hostVenue.rejectedTitle', body: 'mweb.hostVenue.rejectedBody' },
  APPROVED: { severity: 'success', title: 'mweb.hostVenue.approvedTitle', body: 'mweb.hostVenue.approvedBody' },
  CLOSED: { severity: 'warning', title: 'mweb.hostVenue.closedTitle', body: 'mweb.hostVenue.closedBody' },
} as const;

interface Props {
  podId: string;
  venue: PodPendingHostVenue;
  onSent: () => void;
}

/** Where Duncit's review of the host's own venue stands, with the reason and the
 * ways on when rejected. Native twin: OwnVenueReviewCard. */
export default function OwnVenueReviewCard({ podId, venue, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [fixing, setFixing] = useState(false);
  const state = STATES[venue.closed ? 'CLOSED' : venue.review_status];
  const rejected = venue.review_status === 'REJECTED';
  return (
    <Stack spacing={1}>
      <Alert severity={state.severity} data-testid="own-venue-review">
        <AlertTitle>{t(state.title)}</AlertTitle>
        {rejected && venue.rejection_reason && (
          <Box data-testid="own-venue-reason" sx={{ mb: 0.5, fontWeight: 600 }}>
            {t('mweb.hostVenue.reason', { vars: { reason: venue.rejection_reason } })}
          </Box>
        )}
        {t(state.body)}
      </Alert>
      {rejected && !venue.closed && <OwnVenueNextSteps podId={podId} onFix={() => setFixing(true)} onSent={onSent} />}
      {fixing && (
        <OwnVenueFixDialog
          podId={podId}
          venue={venue}
          onClose={() => setFixing(false)}
          onSent={() => {
            setFixing(false);
            onSent();
          }}
        />
      )}
    </Stack>
  );
}
