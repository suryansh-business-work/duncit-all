import { Text, XStack, YStack } from 'tamagui';
import { VenueCameraPurpose } from '@/generated/graphql/graphql';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { RuntimeCamera } from '../pipeline/cameraConfig';
import type { PipelineView } from '../pipeline/useCountingPipeline';
import { DoorTest } from './DoorTest';

function BigCount({
  label,
  value,
  testID,
}: Readonly<{ label: string; value: number; testID: string }>) {
  return (
    <YStack flex={1} alignItems="center" gap={4} aria-label={`${label}: ${value}`}>
      <Text testID={testID} fontSize={36} fontWeight="700" color="$color">
        {value}
      </Text>
      <Text fontSize={13} color="$muted" textAlign="center">
        {label}
      </Text>
    </YStack>
  );
}

/** The counts so far, big: in, out and inside now at a door, with a test of its line; tables in use for a table camera. */
export function CountsBoard({
  camera,
  view,
}: Readonly<{ camera: RuntimeCamera; view: PipelineView }>) {
  const { t } = useStudioCopy();
  if (camera.purpose === VenueCameraPurpose.Tables) {
    return (
      <SurfaceCard>
        <Text
          testID="venue-smart-runtime-tables"
          fontSize={20}
          fontWeight="700"
          color="$color"
          textAlign="center"
        >
          {t('venueSmartCameras.runtime.counts.tablesInUse', {
            vars: { used: view.occupied.length, total: camera.table_zones.length },
          })}
        </Text>
      </SurfaceCard>
    );
  }
  return (
    <SurfaceCard gap={8}>
      <XStack>
        <BigCount
          testID="venue-smart-runtime-in"
          label={t('venueSmartCameras.insights.footfall.in')}
          value={view.totals.in}
        />
        <BigCount
          testID="venue-smart-runtime-out"
          label={t('venueSmartCameras.insights.footfall.out')}
          value={view.totals.out}
        />
        <BigCount
          testID="venue-smart-runtime-inside"
          label={t('venueSmartCameras.insights.footfall.insideNow')}
          value={view.totals.insideNow}
        />
      </XStack>
      <Text fontSize={12} color="$muted" textAlign="center">
        {t('venueSmartCameras.runtime.counts.since')}
      </Text>
      <DoorTest totals={view.totals} />
    </SurfaceCard>
  );
}
