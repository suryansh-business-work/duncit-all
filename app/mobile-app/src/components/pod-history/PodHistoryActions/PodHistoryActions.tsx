import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';
import type { PodMembership } from '@/utils/pod-history';

import { ActionTile } from './ActionTile';

export interface PodHistoryActionsProps {
  item: PodMembership;
  invoiceBusy: boolean;
  ticketBusy: boolean;
  onPodDetails: () => void;
  onInvoice: () => void;
  onTicket: () => void;
  onSupport: () => void;
  /** Set once the pod has happened: opens its photos. */
  onPhotos?: () => void;
}

/**
 * The shortcuts under a booking — RN twin of mWeb's PodHistoryActions. A removed
 * pod keeps only its invoice and help; the way out of a booking is LeaveRow's.
 */
export function PodHistoryActions({
  item,
  invoiceBusy,
  ticketBusy,
  onPodDetails,
  onInvoice,
  onTicket,
  onSupport,
  onPhotos,
}: Readonly<PodHistoryActionsProps>) {
  const { t } = useTranslation();
  const isDeleted = !!item.pod?.is_deleted;
  // The file holds the invoice only when something was paid — same words as mWeb.
  const ticketName = item.payment_id
    ? t('mweb.ticket.download')
    : t('mweb.ticket.downloadTicketOnly');

  return (
    <YStack gap={12}>
      {isDeleted ? (
        <Text testID="ph-deleted-notice" fontSize={13} color="$muted">
          {t('mweb.podHistory.podRemovedNotice')}
        </Text>
      ) : null}
      <XStack testID="pod-history-actions" justifyContent="space-around" alignItems="flex-start">
        {isDeleted ? null : (
          <TourAnchor tour="booking" anchor="booking-ticket">
            <ActionTile
              testID="ph-ticket"
              icon="file-download"
              label={
                ticketBusy ? t('mweb.podHistory.downloading') : t('mweb.podHistory.ticketShort')
              }
              ariaLabel={ticketBusy ? undefined : ticketName}
              disabled={item.status !== 'JOINED' || !item.pod?.id || ticketBusy}
              onPress={onTicket}
            />
          </TourAnchor>
        )}
        {!isDeleted && onPhotos ? (
          <ActionTile
            testID="ph-photos"
            icon="photo-library"
            label={t('mweb.podHistory.photos')}
            onPress={onPhotos}
          />
        ) : null}
        <ActionTile
          testID="ph-invoice"
          icon="receipt-long"
          label={invoiceBusy ? t('mweb.podHistory.downloading') : t('mweb.podHistory.invoice')}
          disabled={!item.payment_id || invoiceBusy}
          onPress={onInvoice}
        />
        {isDeleted ? null : (
          <ActionTile
            testID="ph-pod-details"
            icon="groups"
            label={t('mweb.podHistory.podPage')}
            disabled={!item.pod?.id}
            onPress={onPodDetails}
          />
        )}
        <ActionTile
          testID="ph-support"
          icon="support-agent"
          label={t('mweb.podHistory.supportShort')}
          onPress={onSupport}
        />
      </XStack>
    </YStack>
  );
}
