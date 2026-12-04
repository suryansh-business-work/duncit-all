import type { ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { EVENT_REQUEST_STATUS_COLOR } from '@duncit/availability-calendar';
import { DuncitButton } from '@duncit/buttons';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDateTime } from '../../utils/dateFormat';
import type { EventRequestStatus, HostEventRequestRow, HostRequestClose } from './queries';

interface Props {
  request: HostEventRequestRow;
  /** The request being closed right now, if any — its buttons wait. */
  busyId: string | null;
  onClose: (request: HostEventRequestRow, status: HostRequestClose) => void;
}

/** Every status in the Partner table's words — literal keys, so the copy gate sees each one. */
const STATUS_KEY: Readonly<Record<EventRequestStatus, string>> = {
  OPEN: 'publicPage.eventRequests.statusOpen',
  ACCEPTED: 'publicPage.eventRequests.statusAccepted',
  COUNTERED: 'publicPage.eventRequests.statusCountered',
  REJECTED: 'publicPage.eventRequests.statusRejected',
  FULFILLED: 'publicPage.eventRequests.statusFulfilled',
  DISMISSED: 'publicPage.eventRequests.statusDismissed',
};

/** A labelled line of the card — the Partner table's column, as a row. */
function Line({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <Box>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2">{children}</Typography>
    </Box>
  );
}

/**
 * One event request a member sent the host — the Partner table's row as a
 * card (native's HostEventRequestCard): who asked, their note, the status, any
 * answer, when it was asked and closed, and Mark fulfilled / Dismiss while open.
 */
export default function HostEventRequestCard({ request, busyId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const busy = busyId === request.id;
  const id = `host-event-request-${request.id}`;

  return (
    <Stack component="li" spacing={1.25} sx={{ ...SURFACE_SX, p: 2 }} data-testid={id}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
            {t('publicPage.eventRequests.colRequester')}
          </Typography>
          <Typography variant="subtitle2" component="h3">
            {request.requester_name}
          </Typography>
        </Box>
        <Chip size="small" label={t(STATUS_KEY[request.status])} color={EVENT_REQUEST_STATUS_COLOR[request.status]} data-testid={`${id}-status`} />
      </Stack>
      {request.note && <Line label={t('publicPage.eventRequests.colNote')}>{request.note}</Line>}
      {request.response_note && <Line label={t('publicPage.eventRequests.colOffer')}>{request.response_note}</Line>}
      <Line label={t('publicPage.eventRequests.colRequested')}>{formatDateTime(request.created_at)}</Line>
      {request.closed_at && <Line label={t('publicPage.eventRequests.colClosed')}>{formatDateTime(request.closed_at)}</Line>}
      {request.status === 'OPEN' && (
        <Stack direction="row" spacing={1}>
          <DuncitButton size="small" variant="outlined" disabled={busy} onClick={() => onClose(request, 'FULFILLED')} data-testid={`${id}-fulfil`}>
            {t('publicPage.eventRequests.markFulfilled')}
          </DuncitButton>
          <DuncitButton size="small" disabled={busy} onClick={() => onClose(request, 'DISMISSED')} data-testid={`${id}-dismiss`}>
            {t('publicPage.eventRequests.dismiss')}
          </DuncitButton>
        </Stack>
      )}
    </Stack>
  );
}
