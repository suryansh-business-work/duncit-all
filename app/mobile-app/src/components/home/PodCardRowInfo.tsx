import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { UI_SPACE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  title: string;
  price: string;
  /** The whole date and time, never cut — it lives here, not over the photo. */
  dateText: string;
  /** "N joining now" ("N Attended" once over); empty hides it. */
  joiningText: string;
  spotsText: string;
  /** The pod is over: a checked-calendar icon instead of the people icon. */
  expired: boolean;
  /** The host and/or place line; empty hides it. */
  subText: string;
  /** Stable per-pod prefix for the test ids (e.g. `pod-card-${pod.pod_id}`). */
  testIDPrefix: string;
}

/**
 * The text beside the photo in a row card (a club's "Upcoming at" card), the
 * mockup's layout: the title, the full date and time, who hosts, then who is
 * coming with the price at the foot. mWeb twin: home-page/PodCardRowInfo.
 */
export function PodCardRowInfo({
  title,
  price,
  dateText,
  joiningText,
  spotsText,
  expired,
  subText,
  testIDPrefix,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <YStack flex={1} minWidth={0} paddingVertical={4} paddingRight={4}>
      <Text
        testID={`${testIDPrefix}-title`}
        fontSize={16}
        lineHeight={20}
        fontWeight="600"
        color="$color"
        numberOfLines={1}
      >
        {title}
      </Text>
      <XStack alignItems="center" gap={4} marginTop={UI_SPACE.tight}>
        <MaterialIcons name="event" size={14} color={muted} />
        <Text
          testID={`${testIDPrefix}-date`}
          flex={1}
          fontSize={12}
          lineHeight={16}
          fontWeight="500"
          color="$muted"
          numberOfLines={1}
        >
          {dateText}
        </Text>
      </XStack>
      {subText ? (
        <Text
          marginTop={4}
          fontSize={12}
          lineHeight={16}
          fontWeight="500"
          color="$muted"
          numberOfLines={1}
        >
          {subText}
        </Text>
      ) : null}
      <XStack alignItems="center" gap={UI_SPACE.tight} marginTop="auto">
        <XStack flex={1} minWidth={0} alignItems="center" gap={4}>
          <MaterialIcons name={expired ? 'event-available' : 'group'} size={14} color={muted} />
          <Text
            testID={`${testIDPrefix}-spots`}
            flex={1}
            fontSize={12}
            lineHeight={16}
            fontWeight="500"
            color="$muted"
            numberOfLines={1}
          >
            {joiningText ? (
              <Text color="$success" fontWeight="600">
                {`${joiningText} · `}
              </Text>
            ) : null}
            {spotsText}
          </Text>
        </XStack>
        <Text
          testID={`${testIDPrefix}-price`}
          fontSize={18}
          lineHeight={22}
          fontWeight="700"
          color="$color"
        >
          {price}
        </Text>
      </XStack>
    </YStack>
  );
}
