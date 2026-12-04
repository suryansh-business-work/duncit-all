import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AttendeeAvatar } from '@/components/attendance/AttendeeAvatar';
import type { ClubHostRow as ClubHostRowData } from '@/hooks/useClubHosts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { MetricCell } from '../MetricCell';
import { ToneChip } from '../ToneChip';
import { HostContactPills } from './HostContactPills';
import { ScoreBar } from './ScoreBar';

interface Props {
  host: ClubHostRowData;
  /** The last completed pod's date, already in the admin's date settings, or '' for none. */
  lastPod: string;
  testID: string;
  /** Opens the host's own page. */
  onOpen: () => void;
}

/**
 * One host of the club, as a row of the hosts card — the console table's
 * columns stacked for a phone: avatar and name (with Inactive on the hosts who
 * need a call), how to reach them, last pod, this month against the target,
 * upcoming pods, the score bar and the engagement status. An inactive host's
 * row carries an amber edge, as the console tints the row.
 */
export function ClubHostRow({ host, lastPod, testID, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, warning } = useThemeColors();

  return (
    <YStack
      testID={testID}
      gap={10}
      paddingHorizontal={16}
      paddingVertical={14}
      borderLeftWidth={host.is_inactive ? 4 : 0}
      borderLeftColor="$warning"
    >
      <XStack
        testID={`${testID}-open`}
        tabIndex={0}
        role="button"
        aria-label={host.name}
        onPress={onOpen}
        alignItems="center"
        gap={12}
        pressStyle={PRESS_STYLE.control}
      >
        <AttendeeAvatar uri={host.photo_url ?? ''} name={host.name} size={36} />
        <YStack flex={1} gap={4}>
          <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
            {host.name}
          </Text>
          {host.is_inactive ? (
            <XStack>
              <ToneChip
                testID={`${testID}-inactive`}
                label={t('clubAdmin.hosts.inactiveChip')}
                color={warning}
              />
            </XStack>
          ) : null}
        </YStack>
        <MaterialIcons name="chevron-right" size={22} color={muted} />
      </XStack>
      <HostContactPills contact={host} testID={`${testID}-contact`} />
      <XStack gap={10}>
        <MetricCell
          testID={`${testID}-last-pod`}
          label={t('clubAdmin.hosts.colLastPod')}
          value={lastPod || t('clubAdmin.hosts.noPodYet')}
        />
        <MetricCell
          testID={`${testID}-month`}
          label={t('clubAdmin.hosts.colThisMonth')}
          value={t('clubAdmin.hosts.monthProgress', {
            vars: { done: host.completed_this_month, target: host.monthly_target },
          })}
        />
        <MetricCell
          testID={`${testID}-upcoming`}
          label={t('clubAdmin.hosts.colUpcoming')}
          value={String(host.upcoming_count)}
        />
      </XStack>
      <YStack gap={4}>
        <Text fontSize={12} fontWeight="500" color="$muted">
          {t('clubAdmin.hosts.colScore')}
        </Text>
        <ScoreBar score={host.score} testID={`${testID}-score`} />
      </YStack>
      <XStack alignItems="center" gap={8}>
        <Text fontSize={12} fontWeight="500" color="$muted">
          {t('clubAdmin.hosts.colStatus')}
        </Text>
        <ToneChip testID={`${testID}-status`} label={host.engagement_status_label} color={muted} />
      </XStack>
    </YStack>
  );
}
