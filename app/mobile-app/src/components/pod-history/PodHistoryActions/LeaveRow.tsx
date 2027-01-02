import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';
import type { PodMembership } from '@/utils/pod-history';

import { ActionButton } from './ActionButton';

export interface LeaveRowProps {
  item: PodMembership;
  /** From the shared participation rules — computed once by the parent. */
  canBackout: boolean;
  /** A FREE pod's only way out — shown instead of Backout. */
  canCancelSpot: boolean;
  cancellingSpot: boolean;
  onCancelSpot?: () => void;
  /** True once the server says this pod has no Backout attempts left. */
  backoutMaxed: boolean;
  showRefundState: boolean;
  /** The refund word, from the request rather than the booking's stale copy. */
  refundText: string;
  showRejoin: boolean;
  backingOut: boolean;
  rejoining: boolean;
  onBackout: () => void;
  onBackoutBlocked?: () => void;
  onRejoin: () => void;
  onRefundStatus: () => void;
}

/** "Can't make it?" with the way out, and what follows one: the way back in and
 * where the refund stands. mWeb twin: LeaveRow. */
export function LeaveRow(props: Readonly<LeaveRowProps>) {
  const { t } = useTranslation();
  const { item, canBackout, showRejoin, showRefundState, backoutMaxed, backingOut } = props;
  const cancel = props.canCancelSpot && props.onCancelSpot ? props.onCancelSpot : undefined;
  if (!canBackout && !cancel && !showRejoin && !showRefundState) return null;
  // Only the spent-attempts case has something to say. Backout is also dead
  // while the mutation is in flight, and "you have used them all" is a lie there.
  const onBackoutDisabled = backoutMaxed ? props.onBackoutBlocked : undefined;

  return (
    <YStack gap={spacing.md}>
      {canBackout || cancel ? (
        <XStack gap={spacing.lg} alignItems="center">
          <YStack flex={1} minWidth={0}>
            <Text fontSize={15} fontWeight="700" color="$color">
              {t('mweb.podHistory.cantMakeIt')}
            </Text>
            {canBackout ? (
              <Text fontSize={14} color="$muted">
                {t('mweb.podHistory.cantMakeItBody')}
              </Text>
            ) : null}
          </YStack>
          {canBackout ? (
            <TourAnchor tour="booking" anchor="booking-backout">
              <ActionButton
                testID="ph-backout"
                label={
                  backingOut ? t('mweb.podHistory.backingOut') : t('mweb.podHistory.backoutPod')
                }
                variant="text"
                disabled={item.status !== 'JOINED' || backingOut || backoutMaxed}
                onPress={props.onBackout}
                onDisabledPress={onBackoutDisabled}
              />
            </TourAnchor>
          ) : null}
          {cancel ? (
            <ActionButton
              testID="ph-cancel-spot"
              label={
                props.cancellingSpot
                  ? t('mweb.podHistory.cancellingSpot')
                  : t('mweb.podHistory.cancelSpot')
              }
              variant="text"
              disabled={item.status !== 'JOINED' || props.cancellingSpot}
              onPress={cancel}
            />
          ) : null}
        </XStack>
      ) : null}
      {showRejoin ? (
        <ActionButton
          testID="ph-rejoin"
          icon="replay"
          label={props.rejoining ? t('mweb.podHistory.rejoining') : t('mweb.podHistory.rejoinPod')}
          variant="contained"
          disabled={props.rejoining}
          onPress={props.onRejoin}
        />
      ) : null}
      {showRefundState ? (
        <ActionButton
          testID="ph-refund"
          icon="receipt-long"
          label={t('mweb.podHistory.refundChip', { vars: { status: props.refundText } })}
          onPress={props.onRefundStatus}
        />
      ) : null}
    </YStack>
  );
}
