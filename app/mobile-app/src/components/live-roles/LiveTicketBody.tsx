import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { mapDirectionsUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useLiveTicket } from '@/hooks/useLiveTicket';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { LivePod } from '@/utils/live-roles';

import { LiveSupportButton } from './LiveSupportButton';
import { LiveTicketStatus } from './LiveTicketStatus';

interface Props {
  pod: LivePod;
  onSupport: () => void;
  /** To this booking in Pod History; without a ticket to name it, to the list. */
  onHistory: (membershipId: string | null) => void;
}

/** The guest's live ticket: the QR, the way there, help, and the booking. */
export function LiveTicketBody({ pod, onSupport, onHistory }: Readonly<Props>) {
  const { t } = useTranslation();
  const state = useLiveTicket(pod.pod_id);
  // The same directions link mWeb opens; an online pod has nowhere to go.
  const destination = [pod.venue_name, state.ticket?.venue_address].filter(Boolean).join(', ');

  return (
    <YStack gap={spacing.md} testID="live-ticket">
      <LiveTicketStatus state={state} />
      {/* Side by side; either takes the row when the other is not offered. */}
      <XStack gap={spacing.sm}>
        {destination ? (
          <YStack flex={1}>
            <DuncitButton
              testID="live-directions"
              label={t('mweb.liveRoles.directions')}
              variant="outline"
              tone="neutral"
              radius={radii.md}
              fullWidth
              onPress={() => fireAndForget(Linking.openURL(mapDirectionsUrl(destination)))}
            />
          </YStack>
        ) : null}
        <YStack flex={1}>
          <LiveSupportButton
            labelKey="mweb.liveRoles.needHelp"
            variant="outline"
            onPress={onSupport}
          />
        </YStack>
      </XStack>
      <DuncitButton
        testID="live-history"
        label={t('mweb.liveRoles.viewInHistory')}
        variant="ghost"
        fullWidth
        onPress={() => onHistory(state.ticket?.membership_id ?? null)}
      />
      <Text
        testID="live-name-note"
        fontSize={typography.size.min}
        color="$muted"
        textAlign="center"
      >
        {t('mweb.liveRoles.nameNote')}
      </Text>
    </YStack>
  );
}
