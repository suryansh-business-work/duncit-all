import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  anyVenueCameraOn,
  venueCameraKindLabelKey,
  venueCameraPurposeLabelKey,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { LoadStates } from '../devices/LoadStates';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { CAMERA_STATUS_COPY } from './cameraCopy';
import { CameraStatus } from './CameraStatus';
import { useCameras, type CameraListItem } from './useCameras';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

function CameraRow({ camera, onOpen }: Readonly<{ camera: CameraListItem; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const what = `${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`;
  return (
    <XStack
      testID={`venue-smart-camera-${camera.id}`}
      role="button"
      aria-label={`${camera.name}, ${what}, ${t(CAMERA_STATUS_COPY[camera.status].labelKey)}`}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={14}
      minHeight={64}
      paddingVertical={10}
    >
      <MaterialIcons name={CAMERA_STATUS_COPY[camera.status].icon} size={24} color={accent} />
      <YStack flex={1} gap={4}>
        <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
          {camera.name}
        </Text>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {what}
        </Text>
        <CameraStatus status={camera.status} testID={`venue-smart-camera-${camera.id}-status`} />
      </YStack>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}

function CamerasBody({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const navigation = useNavigation<Navigation>();
  const cameras = useCameras(venueId);
  const list = cameras.data ?? [];
  return (
    <YStack gap={16}>
      <DuncitButton
        testID="venue-smart-cameras-add"
        label={t('venueSmartCameras.cameras.add.title')}
        icon={<MaterialIcons name="add" size={20} color={onPrimary} />}
        size="lg"
        fullWidth
        onPress={() => navigation.navigate('VenueSmartAddCamera')}
      />
      <LoadStates state={cameras} testID="venue-smart-cameras">
        {list.length === 0 ? (
          <EmptyState
            testID="venue-smart-cameras-empty"
            icon="videocam"
            title={t('venueSmartCameras.cameras.emptyTitle')}
            hint={t('venueSmartCameras.cameras.emptyHint')}
          />
        ) : (
          <SurfaceCard gap={4}>
            {list.map((camera) => (
              <CameraRow
                key={camera.id}
                camera={camera}
                onOpen={() => navigation.navigate('VenueSmartCamera', { id: camera.id })}
              />
            ))}
          </SurfaceCard>
        )}
      </LoadStates>
    </YStack>
  );
}

/** Venue Smart: the venue's cameras with how each is doing, and "Add a camera". */
export function CamerasScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('venueSmart.more.cameras')}
      testID="venue-smart-cameras-screen"
      on={anyVenueCameraOn(isOn)}
    >
      {(venueId) => <CamerasBody venueId={venueId} />}
    </VenueSmartPage>
  );
}
