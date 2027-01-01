import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { PodThumb } from '@/components/host-manage/PodThumb';
import {
  ApprovalPill,
  OverflowButton,
  TypePill,
  WarningNote,
} from '@/components/host-manage/HostRowParts';
import { useTranslation } from '@/hooks/useTranslation';
import type { VenueApprovalChip } from '@/utils/venue-approval';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  id: string;
  title: string;
  typeLabel: string;
  /** Free pods wear the success-toned pill, paid ones the primary one. */
  free?: boolean;
  /** The pod's first still, or undefined for the glyph placeholder. */
  cover?: string;
  /** The venue the slot was asked for. */
  venueName: string;
  /** When the host sent the request. */
  requestedOn: string;
  /** When the pod itself is scheduled to run. */
  eventDate: string;
  /** Venue-approval chip meta (computed once by the section — rule 26g). */
  approval: VenueApprovalChip | null;
  /** Rejection note shown under a Venue Rejected pod. */
  rejectedNote: string | null;
  /** Under the row: how to reach the venue (VenueRequestReach), when it has one. */
  footer?: ReactNode;
  onOpen: () => void;
  onActions: () => void;
}

/**
 * A pod whose venue has not answered yet — or has refused. It carries the
 * request's own facts (which venue, when it was asked for, which event date)
 * that Your pods has no room for, and keeps the same actions sheet so the host
 * can still edit, resubmit or cancel from here. mWeb twin (rule 27).
 */
export function VenueRequestRow({
  id,
  title,
  typeLabel,
  free = false,
  cover,
  venueName,
  requestedOn,
  eventDate,
  approval,
  rejectedNote,
  footer,
  onOpen,
  onActions,
}: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <YStack gap={12} paddingHorizontal={16} paddingVertical={16}>
      <XStack alignItems="flex-start" gap={8}>
        <XStack
          testID={`venue-request-open-${id}`}
          tabIndex={0}
          role="button"
          aria-label={t('mweb.common.openPod')}
          onPress={onOpen}
          flex={1}
          alignItems="flex-start"
          gap={12}
          pressStyle={PRESS_STYLE.row}
        >
          <PodThumb uri={cover} />
          <YStack flex={1} gap={4}>
            <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
              {title}
            </Text>
            <Text fontSize={13} color="$muted" numberOfLines={1}>
              {venueName}
            </Text>
            <Text fontSize={13} color="$muted">
              {t('mweb.hostManage.eventDate')}: {eventDate}
            </Text>
            <XStack flexWrap="wrap" gap={8} paddingTop={4}>
              <TypePill label={typeLabel} free={free} />
              {approval ? (
                <ApprovalPill approval={approval} testID={`venue-request-approval-${id}`} />
              ) : null}
            </XStack>
          </YStack>
        </XStack>
        <OverflowButton
          testID={`venue-request-actions-${id}`}
          label={t('mweb.hostManage.podActions')}
          onPress={onActions}
        />
      </XStack>

      <Text fontSize={13} color="$muted">
        {t('mweb.hostManage.requestedOn')}: {requestedOn}
      </Text>
      {rejectedNote ? (
        <WarningNote testID={`venue-request-note-${id}`} text={rejectedNote} />
      ) : null}
      {footer}
    </YStack>
  );
}
