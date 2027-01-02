import { useState } from 'react';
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

import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';
import type { RootStackParamList } from '@/navigation/types';

import { LoadStates } from '../devices/LoadStates';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { LiveCard } from '../live/LiveCard';
import { LiveModeCard } from '../live/LiveModeCard';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { cameraStatusCopy } from './cameraCopy';
import { CameraStatus } from './CameraStatus';
import { useCameras, type CameraListItem } from './useCameras';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

interface CameraRowProps {
  camera: CameraListItem;
  /** Every row after the first has a hairline above it. */
  divided: boolean;
  onOpen: () => void;
}

function CameraRow({ camera, divided, onOpen }: Readonly<CameraRowProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const status = cameraStatusCopy(camera);
  const what = `${t(venueCameraPurposeLabelKey(camera.purpose))} · ${t(venueCameraKindLabelKey(camera.kind))}`;
  return (
    <XStack
      testID={`venue-smart-camera-${camera.id}`}
      role="button"
      aria-label={`${camera.name}, ${what}, ${t(status.labelKey)}`}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={spacing.md}
      minHeight={64}
      paddingVertical={spacing.sm}
      borderTopWidth={divided ? 1 : 0}
      borderTopColor="$cardBorder"
    >
      <IconDisc name={status.icon} />
      <YStack flex={1} gap={4}>
        <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
          {camera.name}
        </Text>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {what}
        </Text>
      </YStack>
      <CameraStatus camera={camera} testID={`venue-smart-camera-${camera.id}-status`} />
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
  // A changed connection setting starts the live view again.
  const [round, setRound] = useState(0);
  return (
    <YStack gap={16}>
      {list.length > 0 ? <LiveCard key={round} cameras={list} /> : null}
      <PinnedActions>
        <DuncitButton
          testID="venue-smart-cameras-add"
          label={t('venueSmartCameras.cameras.add.title')}
          icon={<MaterialIcons name="add" size={20} color={onPrimary} />}
          size="lg"
          fullWidth
          onPress={() => navigation.navigate('VenueSmartAddCamera')}
        />
      </PinnedActions>
      <LoadStates state={cameras} testID="venue-smart-cameras">
        {list.length === 0 ? (
          <EmptyState
            testID="venue-smart-cameras-empty"
            icon="videocam"
            title={t('venueSmartCameras.cameras.emptyTitle')}
            hint={t('venueSmartCameras.cameras.emptyHint')}
          />
        ) : (
          <SurfaceCard gap={0}>
            {list.map((camera, index) => (
              <CameraRow
                key={camera.id}
                camera={camera}
                divided={index > 0}
                onOpen={() => navigation.navigate('VenueSmartCamera', { id: camera.id })}
              />
            ))}
          </SurfaceCard>
        )}
      </LoadStates>
      {list.length > 0 ? (
        <LiveModeCard venueId={venueId} onChanged={() => setRound(round + 1)} />
      ) : null}
    </YStack>
  );
}

/** Venue Smart: the venue's cameras — watch one live, see how each is doing, and "Add a camera". */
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
