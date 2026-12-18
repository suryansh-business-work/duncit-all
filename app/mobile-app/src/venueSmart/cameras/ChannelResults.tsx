import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { VENUE_CHANNEL_RESULT_KEY, type VenueChannelResult } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';

const ICON = { ADDED: 'check-circle', EXISTS: 'info-outline', FAILED: 'error-outline' } as const;

/** Several recorder channels added in one go: how each went, with "Try the rest again" while any was refused. */
export function ChannelResults({
  results,
  busy,
  error,
  onRetry,
  onDone,
}: Readonly<{
  results: readonly VenueChannelResult[];
  busy: boolean;
  error: string | null;
  onRetry: () => void;
  onDone: () => void;
}>) {
  const { t } = useTranslation();
  const { success, muted, danger } = useThemeColors();
  const ink = { ADDED: success, EXISTS: muted, FAILED: danger } as const;
  const failed = results.some((result) => result.state === 'FAILED');
  return (
    <YStack gap={16} testID="venue-smart-channel-results">
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {t('venueSmartCameras.cameras.channels.title')}
      </Text>
      <SurfaceCard gap={12}>
        {results.map((result) => (
          <YStack
            key={result.channel}
            testID={`venue-smart-channel-${result.channel}`}
            role="status"
            gap={2}
          >
            <XStack gap={8} alignItems="center">
              <MaterialIcons name={ICON[result.state]} size={20} color={ink[result.state]} />
              <Text flex={1} fontSize={15} fontWeight="600" color="$color">
                {t('venueSmartCameras.cameras.channels.row', { vars: { channel: result.channel } })}
              </Text>
              <Text fontSize={14} color="$color">
                {t(VENUE_CHANNEL_RESULT_KEY[result.state])}
              </Text>
            </XStack>
            {result.state === 'FAILED' ? (
              <Text fontSize={13} color="$danger">
                {result.reason}
              </Text>
            ) : null}
          </YStack>
        ))}
      </SurfaceCard>
      <ActionError message={error} testID="venue-smart-channels-error" />
      {failed ? (
        <DuncitButton
          testID="venue-smart-channels-retry"
          label={t('venueSmartCameras.cameras.channels.retry')}
          variant="outline"
          fullWidth
          loading={busy}
          onPress={onRetry}
        />
      ) : null}
      <DuncitButton
        testID="venue-smart-channels-done"
        label={t('venueSmartCameras.common.done')}
        fullWidth
        disabled={busy}
        onPress={onDone}
      />
    </YStack>
  );
}
