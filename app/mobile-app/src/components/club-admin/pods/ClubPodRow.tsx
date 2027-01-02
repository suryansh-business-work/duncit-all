import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  coverImageUrl,
  formatMoney,
  POD_ROW_STATUS_COLORS,
  podRowStatus,
  podRowStatusLabel,
} from '@duncit/utils';

import { PodThumb } from '@/components/PodThumb';
import type { ClubAdminPodRow } from '@/hooks/useClubAdminPods';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { StatStrip } from '../StatStrip';
import { ToneChip } from '../ToneChip';
import { useToneColors } from '../tone';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  pod: ClubAdminPodRow;
  /** Start of the pod, already in the admin's date/time settings (rule 11). */
  when: string;
  testID: string;
  /** Opens the pod's detail. */
  onOpen: () => void;
  /** Opens the actions sheet — every per-pod action lives behind it. Left out,
   * the row is read-only (a host's pods on their Club Admin page). */
  onActions?: () => void;
}

/** One pod of the club: title, when, where and the shared status chip, then
 * its figures in one box and who hosts it. The list draws the card. */
export function ClubPodRow({ pod, when, testID, onOpen, onActions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const { currency } = usePublicFinance();
  const tones = useToneColors();
  const status = podRowStatus(pod);
  const hosts = pod.host_names.filter(Boolean).join(', ');
  // "Nobody scanned" is not "nobody came", so an unrecorded pod says so rather
  // than reporting a confident 0 — the same distinction `recorded` draws on the
  // server and the MUI AttendanceChip draws in the portals.
  const attended = pod.attendance.recorded
    ? [pod.attendance.attended_seats, pod.attendance.booked_seats].join(' / ')
    : t('mweb.studioPods.attendedNone');
  // A free pod reads as free, never as a zero price — the same rule mWeb's
  // `podPriceLabel` applies, and the symbol is the admin-configured one rather
  // than a literal (rule 11).
  const price =
    pod.pod_type === 'FREE'
      ? t('mweb.podDetails.free')
      : formatMoney(pod.pod_amount, { symbol: currency });

  return (
    <YStack testID={testID} gap={8} paddingHorizontal={16} paddingVertical={12}>
      <XStack alignItems="flex-start" gap={8}>
        {pod.pod_images_and_videos ? (
          <PodThumb testID={`${testID}-thumb`} url={coverImageUrl(pod.pod_images_and_videos)} />
        ) : null}
        <YStack
          testID={`${testID}-open`}
          tabIndex={0}
          role="button"
          aria-label={pod.pod_title}
          onPress={onOpen}
          flex={1}
          gap={8}
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
            {pod.pod_title}
          </Text>
          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {when}
          </Text>
          {pod.place_label ? (
            <Text testID={`${testID}-place`} fontSize={12} color="$muted" numberOfLines={1}>
              {pod.place_label}
            </Text>
          ) : null}
          <XStack>
            <ToneChip
              testID={`${testID}-status`}
              label={podRowStatusLabel(status, t)}
              color={tones[POD_ROW_STATUS_COLORS[status]]}
            />
          </XStack>
        </YStack>
        {onActions ? (
          <XStack
            hitSlop={hitSlopFor(40)}
            testID={`${testID}-actions`}
            tabIndex={0}
            role="button"
            aria-label={t('mweb.hostManage.podActions')}
            onPress={onActions}
            width={40}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={20}
            backgroundColor="$soft"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="more-vert" size={20} color={ink} />
          </XStack>
        ) : null}
      </XStack>
      <StatStrip
        stats={[
          {
            testID: `${testID}-spots`,
            label: t('mweb.studioPods.spots'),
            value: [pod.seats_taken, pod.no_of_spots].join(' / '),
          },
          { testID: `${testID}-attended`, label: t('mweb.studioPods.attended'), value: attended },
          { testID: `${testID}-ticket`, label: t('mweb.studioPods.ticket'), value: price },
        ]}
      />
      <Text testID={`${testID}-hosts`} fontSize={12} color="$muted">
        {t('mweb.studioPods.hosts')}: {hosts || t('mweb.studioPods.hostsNone')}
      </Text>
    </YStack>
  );
}
