import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing, typography } from '@duncit/auth-tokens';
import { mapDirectionsUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useLiveTicket } from '@/hooks/useLiveTicket';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { livePlace, type LivePod } from '@/utils/live-roles';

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
  const { formatTime } = useDateFormat();
  const { onPrimary } = useThemeColors();
  const state = useLiveTicket(pod.pod_id);
  // The same directions link mWeb opens; an online pod has nowhere to go.
  const destination = [pod.venue_name, state.ticket?.venue_address].filter(Boolean).join(', ');

  return (
    <YStack gap={spacing.lg} testID="live-ticket">
      <Text fontSize={typography.size.hint} color="$muted" textAlign="center">
        {[formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ')}
      </Text>
      <LiveTicketStatus state={state} />
      <YStack gap={spacing.sm}>
        {destination ? (
          <DuncitButton
            testID="live-directions"
            label={t('mweb.liveRoles.directions')}
            fullWidth
            icon={<MaterialIcons name="directions" size={18} color={onPrimary} />}
            onPress={() => fireAndForget(Linking.openURL(mapDirectionsUrl(destination)))}
          />
        ) : null}
        <LiveSupportButton labelKey="mweb.liveRoles.needHelp" onPress={onSupport} />
        <DuncitButton
          testID="live-history"
          label={t('mweb.liveRoles.viewInHistory')}
          variant="ghost"
          fullWidth
          onPress={() => onHistory(state.ticket?.membership_id ?? null)}
        />
      </YStack>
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
