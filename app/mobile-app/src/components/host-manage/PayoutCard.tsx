import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hostPayoutLines, hostPayoutTotal, type HostPayoutLine } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { HostPayout } from '@/hooks/useHostPayouts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

type Status = 'PENDING' | 'APPROVED' | 'REJECTED';
const STATUS_BG: Record<Status, string> = {
  PENDING: '$warning',
  APPROVED: '$success',
  REJECTED: '$danger',
};

function StatusPill({ status }: Readonly<{ status: string }>) {
  return (
    <XStack
      alignSelf="flex-start"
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
    <XStack gap={spacing.sm} justifyContent="space-between">
      <Text flexShrink={1} fontSize={12} color="$muted">
        {label}
      </Text>
      <Text fontSize={12} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

interface Props {
  payout: HostPayout;
  symbol: string;
  /** The newest payout starts open. */
  first: boolean;
}

/**
 * One payout: the amount up front and its breakdown behind it. Lines and total
 * come from @duncit/utils — the same words and numbers mWeb and the Partners
 * console show (rule 27).
 */
export function PayoutCard({ payout, symbol, first }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [open, setOpen] = useState(first);
  const fmt = (n: number) => `${symbol}${n.toFixed(2)}`;
  const label = (line: HostPayoutLine) =>
    line.vars ? t(line.key, { vars: line.vars }) : t(line.key);
  const lines = hostPayoutLines(payout.breakdown);
  const total = hostPayoutTotal(payout);

  return (
    <SurfaceCard padding={0} testID={`host-share-row-${payout.id}`}>
      <XStack
        testID={`host-share-row-${payout.id}-toggle`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${payout.pod_title}, ${payout.status}, ${label(total)} ${fmt(total.value)}`}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.control}
        alignItems="center"
        gap={12}
        paddingHorizontal={16}
        paddingVertical={14}
      >
        <YStack flex={1} gap={8}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
            {payout.pod_title}
          </Text>
          <StatusPill status={payout.status} />
        </YStack>
        <YStack alignItems="flex-end">
          <Text fontSize={12} color="$muted">
            {label(total)}
          </Text>
          <Text fontSize={16} fontWeight="700" color="$color">
            {fmt(total.value)}
          </Text>
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={muted} />
      </XStack>
      {open ? (
        <YStack gap={8} paddingHorizontal={16} paddingBottom={14}>
          {lines.map((line) => (
            <PayoutLine key={line.key} label={label(line)} value={fmt(line.value)} />
          ))}
          <YStack height={1} backgroundColor="$borderColor" />
          <XStack gap={spacing.sm} justifyContent="space-between">
            <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color">
              {label(total)}
            </Text>
            <Text fontSize={14} fontWeight="700" color="$accent">
              {fmt(total.value)}
            </Text>
          </XStack>
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
