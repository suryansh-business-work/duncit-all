import { ScrollView, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { WaitingVenueRequest } from '@duncit/utils';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';

import { Countdown } from './Countdown';
import type { ToastLook } from './look';

interface Props<Row extends WaitingVenueRequest> {
  look: ToastLook<Row>;
  requests: Row[];
  onOpen: (request: Row) => void;
}

/** The open list takes this share of the screen at most. */
const MAX_SHARE = 0.4;

/** Each waiting request with the venue it is for — one owner can have several venues. */
export function VenueRequestList<Row extends WaitingVenueRequest>({
  look,
  requests,
  onOpen,
}: Readonly<Props<Row>>) {
  const { formatDateTime } = useDateFormat();
  const { muted } = useThemeColors();
  const { height } = useWindowDimensions();
  return (
    <ScrollView aria-label={look.listLabel} style={{ maxHeight: height * MAX_SHARE }}>
      {requests.map((request) => (
        <XStack
          key={request.slot_id}
          testID={`venue-request-${request.slot_id}`}
          role="button"
          tabIndex={0}
          aria-label={look.openLabel(request)}
          onPress={() => onOpen(request)}
          minHeight={56}
          alignItems="center"
          gap={spacing.sm}
          paddingHorizontal={spacing.md}
          paddingVertical={spacing.sm}
          pressStyle={PRESS_STYLE.row}
        >
          <YStack flex={1}>
            <XStack alignItems="center" gap={spacing.sm}>
              <Text flex={1} fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
                {request.venue_name}
              </Text>
              {request.cancels_at === null ? null : <Countdown cancelsAt={request.cancels_at} />}
            </XStack>
            <Text fontSize={13} color="$muted" numberOfLines={1}>
              {`${look.rowNote(request)} · ${formatDateTime(request.start_at)}`}
            </Text>
          </YStack>
          <MaterialIcons name="chevron-right" size={20} color={muted} />
        </XStack>
      ))}
    </ScrollView>
  );
}
