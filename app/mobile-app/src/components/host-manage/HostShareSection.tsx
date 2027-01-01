import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { EmptyLine } from '@/components/host-manage/HostRowParts';
import { PayoutCard } from '@/components/host-manage/PayoutCard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { HostPayout } from '@/hooks/useHostPayouts';
import { useTranslation } from '@/hooks/useTranslation';

interface HostShareSectionProps {
  payouts: HostPayout[];
  symbol: string;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/** "Host Share" — every completion payout this host has earned, with status.
 *
 * The screen owns the payouts hook (so completing a pod can refetch this list),
 * and the section refetches itself whenever the screen regains focus — it used
 * to fetch once at mount and then never again, so a share earned after the
 * first visit simply never appeared. A load FAILURE renders its own message:
 * showing "Complete a pod to see your share here." for a network error told a
 * host with completed pods that they had none. */
export function HostShareSection({
  payouts,
  symbol,
  isLoading,
  error,
  refetch,
}: Readonly<HostShareSectionProps>) {
  const navigation = useNavigation();
  const { t } = useTranslation();
  useEffect(
    () => navigation.addListener('focus', () => fireAndForget(refetch())),
    [navigation, refetch],
  );

  let body = null;
  if (isLoading) {
    body = (
      <YStack paddingVertical={20} alignItems="center">
        <Spinner testID="host-share-loading" color="$primary" />
      </YStack>
    );
  } else if (error) {
    body = (
      <Text role="alert" testID="host-share-error" padding={16} fontSize={13} color="$danger">
        {error}
      </Text>
    );
  } else if (payouts.length === 0) {
    body = (
      <EmptyLine testID="host-share-empty" text={t('mweb.hostManage.completeAPodToSeeYour')} />
    );
  }

  return (
    <YStack gap={12} testID="host-share-section">
      <XStack alignItems="center" gap={12}>
        <Text flex={1} fontSize={14} color="$muted" lineHeight={20}>
          {t('studioMenu.info.hostShare')}
        </Text>
        <Text fontSize={14} fontWeight="600" color="$muted">
          {payouts.length}
        </Text>
      </XStack>
      {body ? <SurfaceCard padding={0}>{body}</SurfaceCard> : null}
      {body
        ? null
        : payouts.map((payout, index) => (
            <PayoutCard key={payout.id} payout={payout} symbol={symbol} first={index === 0} />
          ))}
    </YStack>
  );
}
