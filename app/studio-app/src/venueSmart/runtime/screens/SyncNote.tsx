import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { PowerReading } from '../pipeline/fpsPolicy';
import type { OutboxSync } from '../sync/useOutboxSync';

/**
 * Under the counts, only when there is something to say: a reminder to charge
 * the phone, counts waiting to reach Duncit (with "Retry sync"), and a plain
 * warning when old counts had to be let go.
 */
export function SyncNote({ sync, power }: Readonly<{ sync: OutboxSync; power: PowerReading }>) {
  const { t } = useStudioCopy();
  const { warning } = useThemeColors();
  return (
    <YStack gap={8}>
      {power.charging ? null : (
        <Text testID="venue-smart-runtime-power" fontSize={13} color="$muted">
          {t('venueSmartCameras.runtime.keepOpen')}
        </Text>
      )}
      {sync.problem === 'offline' ? (
        <XStack gap={8} alignItems="center" role="alert">
          <MaterialIcons name="cloud-off" size={18} color={warning} />
          <Text testID="venue-smart-runtime-offline" flex={1} fontSize={14} color="$warning">
            {t('venueSmartCameras.runtime.sync.offline')}
          </Text>
        </XStack>
      ) : null}
      {sync.dropped > 0 ? (
        <Text testID="venue-smart-runtime-dropped" fontSize={14} color="$danger" role="alert">
          {t('venueSmartCameras.runtime.sync.dropped', { vars: { count: sync.dropped } })}
        </Text>
      ) : null}
      {sync.pending > 0 ? (
        <XStack gap={12} alignItems="center">
          <Text testID="venue-smart-runtime-pending" flex={1} fontSize={14} color="$color">
            {t('venueSmartCameras.runtime.sync.waiting', { vars: { count: sync.pending } })}
          </Text>
          <DuncitButton
            testID="venue-smart-runtime-sync"
            label={t('venueSmartCameras.runtime.sync.retry')}
            variant="outline"
            size="sm"
            onPress={sync.flush}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
