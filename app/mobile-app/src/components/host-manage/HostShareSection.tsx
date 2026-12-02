import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { hostPayoutLines, hostPayoutTotal, type HostPayoutLine } from '@duncit/utils';

import { EmptyLine } from '@/components/host-manage/HostRowParts';
import { HostSectionHeader } from '@/components/host-manage/HostSectionHeader';
import { RowGroup } from '@/components/host-manage/RowGroup';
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

type Status = 'PENDING' | 'APPROVED' | 'REJECTED';
const STATUS_BG: Record<Status, string> = {
  PENDING: '$warning',
  APPROVED: '$success',
  REJECTED: '$danger',
};

function StatusPill({ status }: Readonly<{ status: string }>) {
  return (
    <XStack
      height={24}
      paddingHorizontal={10}
      alignItems="center"
      borderRadius={999}
      backgroundColor={STATUS_BG[status as Status] ?? '$muted'}
    >
      <Text fontSize={12} fontWeight="600" color="$onPrimary">
        {status}
      </Text>
    </XStack>
  );
}

function PayoutLine({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <XStack justifyContent="space-between">
      <Text fontSize={12} color="$muted">
        {label}
      </Text>
      <Text fontSize={12} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

/** One payout: its breakdown lines and payable amount from @duncit/utils — the
 * same words and numbers mWeb and the Partners console show (rule 27). */
function PayoutCard({ payout, symbol }: Readonly<{ payout: HostPayout; symbol: string }>) {
  const { t } = useTranslation();
  const fmt = (n: number) => `${symbol}${n.toFixed(2)}`;
  const label = (line: HostPayoutLine) =>
    line.vars ? t(line.key, { vars: line.vars }) : t(line.key);
  const lines = hostPayoutLines(payout.breakdown);
  const total = hostPayoutTotal(payout);
  return (
    <YStack gap={6} paddingHorizontal={16} paddingVertical={14}>
      <XStack alignItems="center" gap={8}>
        <Text flex={1} fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
          {payout.pod_title}
        </Text>
        <StatusPill status={payout.status} />
      </XStack>
      {lines.length > 0 ? (
        <YStack gap={2}>
          {lines.map((line) => (
            <PayoutLine key={line.key} label={label(line)} value={fmt(line.value)} />
          ))}
        </YStack>
      ) : null}
      <XStack justifyContent="space-between">
        <Text fontSize={14} fontWeight="600" color="$color">
          {label(total)}
        </Text>
        <Text fontSize={14} fontWeight="700" color="$accent">
          {fmt(total.value)}
        </Text>
      </XStack>
    </YStack>
  );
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

  return (
    <YStack gap={12} testID="host-share-section">
      <HostSectionHeader title={t('mweb.hostManage.hostShare')} count={payouts.length} />
      <RowGroup>
        {isLoading ? (
          <YStack paddingVertical={20} alignItems="center">
            <Spinner testID="host-share-loading" color="$primary" />
          </YStack>
        ) : null}
        {!isLoading && error ? (
          <Text role="alert" testID="host-share-error" padding={16} fontSize={13} color="$danger">
            {error}
          </Text>
        ) : null}
        {!isLoading && !error && payouts.length === 0 ? (
          <EmptyLine testID="host-share-empty" text={t('mweb.hostManage.completeAPodToSeeYour')} />
        ) : null}
        {payouts.map((payout) => (
          <PayoutCard key={payout.id} payout={payout} symbol={symbol} />
        ))}
      </RowGroup>
    </YStack>
  );
}
