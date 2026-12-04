import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToneChip } from '@/components/brand-orders/ToneChip';
import { eventStatusChip } from '@/components/venue-event-requests/event-request-status';
import { EventRequestStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { HostEventRequestRow, HostRequestClose } from '@/hooks/useHostEventRequests';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  request: HostEventRequestRow;
  /** The request being closed right now, if any — its buttons wait. */
  busyId: string | null;
  onClose: (request: HostEventRequestRow, status: HostRequestClose) => void;
}

/** Every status in the Partner table's words — literal keys, so the copy gate sees each one. */
const STATUS_KEY: Readonly<Record<EventRequestStatus, string>> = {
  [EventRequestStatus.Open]: 'publicPage.eventRequests.statusOpen',
  [EventRequestStatus.Accepted]: 'publicPage.eventRequests.statusAccepted',
  [EventRequestStatus.Countered]: 'publicPage.eventRequests.statusCountered',
  [EventRequestStatus.Rejected]: 'publicPage.eventRequests.statusRejected',
  [EventRequestStatus.Fulfilled]: 'publicPage.eventRequests.statusFulfilled',
  [EventRequestStatus.Dismissed]: 'publicPage.eventRequests.statusDismissed',
};

/** A labelled line of the card — the Partner table's column, as a row. */
function Line({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <YStack gap={2}>
      <Text fontSize={12} color="$muted">
        {label}
      </Text>
      <Text fontSize={14} color="$color">
        {children}
      </Text>
    </YStack>
  );
}

/**
 * One event request a member sent the host — the Partner table's row as a
 * card: who asked, their note, the status, any answer, when it was asked and
 * closed, and Mark fulfilled / Dismiss while it is still open.
 */
export function HostEventRequestCard({ request, busyId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  // The tone the venue inbox gives each status; the words are the Partner table's.
  const { tone } = eventStatusChip(request.status, t);
  const busy = busyId === request.id;

  return (
    <SurfaceCard gap={10} testID={`host-event-request-${request.id}`}>
      <XStack justifyContent="space-between" alignItems="center" gap={8}>
        <YStack flex={1} gap={2}>
          <Text fontSize={12} color="$muted">
            {t('publicPage.eventRequests.colRequester')}
          </Text>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
            {request.requester_name}
          </Text>
        </YStack>
        <ToneChip
          label={t(STATUS_KEY[request.status])}
          tone={tone}
          testID={`host-event-request-${request.id}-status`}
        />
      </XStack>
      {request.note ? (
        <Line label={t('publicPage.eventRequests.colNote')}>{request.note}</Line>
      ) : null}
      {request.response_note ? (
        <Line label={t('publicPage.eventRequests.colOffer')}>{request.response_note}</Line>
      ) : null}
      <Line label={t('publicPage.eventRequests.colRequested')}>
        {fmt.formatDateTime(request.created_at)}
      </Line>
      {request.closed_at ? (
        <Line label={t('publicPage.eventRequests.colClosed')}>
          {fmt.formatDateTime(request.closed_at)}
        </Line>
      ) : null}
      {request.status === EventRequestStatus.Open ? (
        <XStack gap={8} flexWrap="wrap">
          <DuncitButton
            testID={`host-event-request-${request.id}-fulfil`}
            label={t('publicPage.eventRequests.markFulfilled')}
            onPress={() => onClose(request, EventRequestStatus.Fulfilled)}
            disabled={busy}
            variant="outline"
            tone="neutral"
            size="sm"
          />
          <DuncitButton
            testID={`host-event-request-${request.id}-dismiss`}
            label={t('publicPage.eventRequests.dismiss')}
            onPress={() => onClose(request, EventRequestStatus.Dismissed)}
            disabled={busy}
            variant="ghost"
            tone="neutral"
            size="sm"
          />
        </XStack>
      ) : null}
    </SurfaceCard>
  );
}
