import { useEffect } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { venueCameraPurposeLabelKey } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { EmptyState } from '@/components/EmptyState';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { IconDisc } from '@/studio/components/IconDisc';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { CameraStatus } from '@/venueSmart/cameras/CameraStatus';
import { LoadStates } from '@/venueSmart/devices/LoadStates';
import { useRuntimeCameras } from '../useRuntimeCameras';

type RuntimeCameraItem = NonNullable<ReturnType<typeof useRuntimeCameras>['data']>[number];

function PickRow({
  camera,
  divided,
  onPick,
}: Readonly<{ camera: RuntimeCameraItem; divided: boolean; onPick: () => void }>) {
  const { t } = useStudioCopy();
  const { muted } = useThemeColors();
  const what = t(venueCameraPurposeLabelKey(camera.purpose));
  return (
    <XStack
      testID={`venue-smart-runtime-pick-${camera.id}`}
      role="button"
      aria-label={`${camera.name}, ${what}`}
      tabIndex={0}
      onPress={onPick}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={spacing.md}
      minHeight={64}
      paddingVertical={spacing.sm}
      borderTopWidth={divided ? 1 : 0}
      borderTopColor="$borderColor"
    >
      <IconDisc name="videocam" />
      <YStack flex={1} gap={4}>
        <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
          {camera.name}
        </Text>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {camera.area ? `${what} · ${camera.area}` : what}
        </Text>
        <CameraStatus camera={camera} testID={`venue-smart-runtime-pick-${camera.id}-status`} />
      </YStack>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}

/**
 * Which of the venue's phone cameras this phone is: the owner chose this phone
 * for each of them. With only one there is nothing to ask: while `startAlone`
 * it is picked at once.
 */
export function CameraPicker({
  venueId,
  token,
  startAlone,
  onPick,
}: Readonly<{
  venueId: string;
  token: string;
  startAlone: boolean;
  onPick: (id: string) => void;
}>) {
  const { t } = useStudioCopy();
  const cameras = useRuntimeCameras(venueId, token);
  const list = cameras.data ?? [];
  const only = startAlone && list.length === 1 ? list[0]?.id : undefined;
  useEffect(() => {
    if (only) onPick(only);
  }, [only, onPick]);
  return (
    <LoadStates state={cameras} testID="venue-smart-runtime-pick">
      {list.length === 0 ? (
        <EmptyState
          testID="venue-smart-runtime-pick-empty"
          icon="videocam-off"
          title={t('venueSmartCameras.runtime.pick.emptyTitle')}
          hint={t('venueSmartCameras.runtime.pick.emptyHint')}
          actionLabel={t('venueSmartCameras.common.retry')}
          onAction={cameras.retry}
          actionTestID="venue-smart-runtime-pick-reload"
        />
      ) : (
        <YStack gap={8}>
          <Text role="heading" fontSize={15} color="$muted">
            {t('venueSmartCameras.runtime.pick.title')}
          </Text>
          <SurfaceCard>
            {list.map((camera, index) => (
              <PickRow
                key={camera.id}
                camera={camera}
                divided={index > 0}
                onPick={() => onPick(camera.id)}
              />
            ))}
          </SurfaceCard>
        </YStack>
      )}
    </LoadStates>
  );
}
