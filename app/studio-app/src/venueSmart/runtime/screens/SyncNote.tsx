import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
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
  const { accent, warning } = useThemeColors();
  return (
    <YStack gap={8}>
      {power.charging ? null : (
        <XStack
          gap={spacing.md}
          padding={spacing.lg}
          borderRadius={radii.lg}
          backgroundColor="$soft"
        >
          <MaterialIcons name="battery-charging-full" size={18} color={accent} />
          <Text testID="venue-smart-runtime-power" flex={1} fontSize={14} color="$color">
            {t('venueSmartCameras.runtime.keepOpen')}
          </Text>
        </XStack>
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
        <SurfaceCard flexDirection="row" alignItems="center" gap={spacing.md}>
          <Text testID="venue-smart-runtime-pending" flex={1} fontSize={14} color="$color">
            {t('venueSmartCameras.runtime.sync.waiting', { vars: { count: sync.pending } })}
          </Text>
          <DuncitButton
            testID="venue-smart-runtime-sync"
            label={t('venueSmartCameras.runtime.sync.retry')}
            variant="ghost"
            size="sm"
            onPress={sync.flush}
          />
        </SurfaceCard>
      ) : null}
    </YStack>
  );
}
