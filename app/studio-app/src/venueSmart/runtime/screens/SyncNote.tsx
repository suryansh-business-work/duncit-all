import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import type { PowerReading } from '../pipeline/fpsPolicy';
import type { OutboxSync } from '../sync/useOutboxSync';

/** The battery as the screen says it: charging, the charge left, or nothing when the phone cannot tell. */
function powerWords(
  power: PowerReading,
  t: (key: string, options?: { vars: Record<string, number> }) => string,
): string | null {
  if (power.charging) return t('venueSmartCameras.runtime.power.charging');
  if (power.batteryLevel < 0) return null;
  return t('venueSmartCameras.runtime.power.battery', {
    vars: { level: Math.round(power.batteryLevel * 100) },
  });
}

/**
 * Under the counts: how hard the phone works (frames a second, battery) and
 * whether the counts reached Duncit — with "Retry sync" while some wait, and
 * a plain warning when old counts had to be let go.
 */
export function SyncNote({
  sync,
  power,
  fps,
}: Readonly<{ sync: OutboxSync; power: PowerReading; fps: number }>) {
  const { t } = useStudioCopy();
  const { warning } = useThemeColors();
  const battery = powerWords(power, t);
  const fpsWords = t('venueSmartCameras.runtime.power.fps', { vars: { fps } });
  return (
    <YStack gap={8}>
      <Text testID="venue-smart-runtime-power" fontSize={13} color="$muted">
        {battery ? `${fpsWords} · ${battery}` : fpsWords}
      </Text>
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
