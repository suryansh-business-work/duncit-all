import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { InsightSummaryItem } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  title: string;
  /** Accepted for existing callers, no longer drawn: the title says it. */
  subtitle?: string;
  /** What the chart measures, shown when the host taps the info button. */
  info?: string;
  /** Total / Average / Best chips drawn above the chart. */
  summary?: readonly InsightSummaryItem[];
  empty: boolean;
  action?: ReactNode;
  children: ReactNode;
  testID?: string;
}

/** The chips under a chart title: one small label over its value each. */
function SummaryRow({
  items,
  testID,
}: Readonly<{ items: readonly InsightSummaryItem[]; testID: string }>) {
  return (
    <XStack testID={`${testID}-summary`} gap={8}>
      {items.map((item) => (
        <YStack
          key={item.label}
          flex={1}
          minWidth={0}
          paddingHorizontal={10}
          paddingVertical={8}
          borderRadius={12}
          backgroundColor="$soft"
        >
          <Text fontSize={11} color="$muted" numberOfLines={1}>
            {item.label}
          </Text>
          <Text fontSize={14} fontWeight="600" color="$color" numberOfLines={1}>
            {item.value}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}

/** Surface card for one insights chart — renders the chart or a consistent
 * "No data available" empty state. Mirrors mWeb's InsightChartCard. */
export function InsightCard({
  title,
  info,
  summary,
  empty,
  action,
  children,
  testID = 'insight-card',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, color } = useThemeColors();
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <SurfaceCard testID={testID} gap={8}>
      <XStack alignItems="center" gap={8} minHeight={36}>
        <Text testID={`${testID}-title`} flex={1} fontSize={16} fontWeight="600" color="$color">
          {title}
        </Text>
        {info ? (
          <XStack
            hitSlop={hitSlopFor(36)}
            testID={`${testID}-info`}
            tabIndex={0}
            role="button"
            aria-label={t('mweb.hostDashboard.insights.aboutChart')}
            aria-expanded={infoOpen}
            onPress={() => setInfoOpen((open) => !open)}
            width={36}
            height={36}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            pressStyle={PRESS_STYLE.ghost}
          >
            <MaterialIcons name="info-outline" size={18} color={color} />
          </XStack>
        ) : null}
        {action}
      </XStack>
      {info && infoOpen ? (
        <Text testID={`${testID}-info-text`} fontSize={13} lineHeight={18} color="$muted">
          {info}
        </Text>
      ) : null}
      {empty ? (
        <YStack
          testID={`${testID}-empty`}
          alignItems="center"
          justifyContent="center"
          gap={8}
          paddingVertical={32}
        >
          <MaterialIcons name="insights" size={32} color={muted} />
          <Text fontSize={14} fontWeight="500" color="$muted">
            No data available
          </Text>
        </YStack>
      ) : (
        <>
          {summary?.length ? <SummaryRow items={summary} testID={testID} /> : null}
          {children}
        </>
      )}
    </SurfaceCard>
  );
}
