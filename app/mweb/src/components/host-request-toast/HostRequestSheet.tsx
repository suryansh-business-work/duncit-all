import { useNavigate } from 'react-router';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { hostRequestTone, venueRequestsChanged } from '@duncit/utils';

import ResponsiveDialog from '../ResponsiveDialog';
import Countdown from '../venue-request-toast/Countdown';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import CounterSummary from './CounterSummary';
import HostRequestActions from './HostRequestActions';
import OwnVenueNextSteps from './OwnVenueNextSteps';
import type { HostRow } from './useHostLook';

interface Props {
  update: HostRow;
  onClose: () => void;
}

const HEADLINE = {
  countered: { key: 'mweb.hostRequestToast.titleCountered', severity: 'warning' },
  rejected: { key: 'mweb.hostRequestToast.titleRejected', severity: 'error' },
  expired: { key: 'mweb.hostRequestToast.titleExpired', severity: 'warning' },
} as const;

/** One update, answered in place: the counter's three answers, another venue, or the venue's contact. */
export default function HostRequestSheet({ update, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime, formatTime } = useDateFormat();
  const navigate = useNavigate();
  const countered = update.kind === 'COUNTERED';
  const headline = HEADLINE[hostRequestTone(update.kind)];
  const done = () => {
    venueRequestsChanged();
    onClose();
  };

  return (
    <ResponsiveDialog
      open
      onClose={onClose}
      title={t(update.own_venue ? 'mweb.hostVenue.rejectedTitle' : headline.key)}
      testId="host-request-sheet"
    >
      <Stack spacing={1.5} sx={{ pb: 2 }}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Stack sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2">{`${update.venue_name} · ${update.pod_title}`}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {`${formatDateTime(update.start_at)} – ${formatTime(update.end_at)}`}
            </Typography>
          </Stack>
          {update.cancels_at !== null && <Countdown cancelsAt={update.cancels_at} />}
        </Stack>
        {!countered && (
          <Alert severity={headline.severity} data-testid="host-request-reason">
            {update.reason
              ? t('mweb.hostRequestToast.reasonLabel', { vars: { reason: update.reason } })
              : t(update.kind === 'EXPIRED' ? 'mweb.hostRequestToast.captionExpired' : 'mweb.hostRequestToast.captionRejected')}
          </Alert>
        )}
        {countered && <CounterSummary podId={update.pod_id} podTitle={update.pod_title} venueName={update.venue_name} onAnswered={done} />}
        {update.own_venue ? (
          <OwnVenueNextSteps podId={update.pod_id} onFix={() => navigate(`/host/pod-pending/${update.pod_id}`)} onSent={onClose} />
        ) : (
          <HostRequestActions podId={update.pod_id} update={update} venueId={update.venue_id} onSent={onClose} />
        )}
        {/* No slot was asked of an external venue; "Fix venue and resend" opens that page. */}
        {!update.own_venue && (
          <DuncitButton variant="text" onClick={() => navigate(`/host/pod-pending/${update.pod_id}`)} data-testid="host-request-open-page">
            {t('mweb.hostRequestToast.requestPage')}
          </DuncitButton>
        )}
      </Stack>
    </ResponsiveDialog>
  );
}
