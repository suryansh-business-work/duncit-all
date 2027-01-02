import type { ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { spacing } from '@duncit/auth-tokens';

import type { PodRequestRow as Row } from '@/hooks/usePodRequests';
import type { RootStackParamList } from '@/navigation/types';
import { formatDate } from '@/utils/date-format';
import { podRequestCounterpart } from '@duncit/utils';
import { PartnerAvatar } from './PartnerAvatar';
import { PodRequestStatusChip } from './PodRequestStatusChip';

interface Props {
  request: Row;
  /** Inline answers on the Requests tab. */
  actions?: ReactNode;
}

/**
 * One request in a studio list: who it is with, the note, the date and the
 * status; a tap opens its detail. The list's card draws the surface.
 */
export function PodRequestRow({ request, actions }: Readonly<Props>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const who = podRequestCounterpart(request);
  return (
    <YStack testID={`pod-request-row-${request.id}`} padding={spacing.card} gap={spacing.sm}>
      <XStack
        role="button"
        tabIndex={0}
        aria-label={who.name}
        onPress={() => navigation.navigate('PodRequestDetail', { id: request.id })}
        pressStyle={PRESS_STYLE.surface}
        alignItems="center"
        gap={spacing.md}
      >
        <PartnerAvatar kind={who.kind} imageUrl={who.imageUrl} size={56} />
        <YStack flex={1} gap={spacing.xs}>
          {/* A venue's name wraps to a second line rather than being cut. */}
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
            {who.name}
          </Text>
          {who.subtitle ? (
            <Text fontSize={12} color="$muted" numberOfLines={2}>
              {who.subtitle}
            </Text>
          ) : null}
          {request.note ? (
            <Text fontSize={12} color="$muted" numberOfLines={2}>
              {request.note}
            </Text>
          ) : null}
          <Text testID={`pod-request-date-${request.id}`} fontSize={12} color="$muted">
            {formatDate(request.created_at)}
          </Text>
        </YStack>
        <PodRequestStatusChip status={request.status} testID={`pod-request-status-${request.id}`} />
      </XStack>
      {actions}
    </YStack>
  );
}
