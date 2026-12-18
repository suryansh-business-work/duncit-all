import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { anyVenueCameraOn } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueCameraPurpose } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { LoadStates } from '../devices/LoadStates';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { CameraManage } from './CameraManage';
import { CameraSettingsCard } from './CameraSettingsCard';
import { CameraSummaryCard } from './CameraSummaryCard';
import { useCamera, useReloadOnReturn, type CameraDetail } from './useCameras';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The one set-up a camera needs: a door's counting line, or the tables it watches. */
function SetupRow({ camera, onOpen }: Readonly<{ camera: CameraDetail; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const door = camera.purpose === VenueCameraPurpose.Entry;
  const zones = camera.table_zones.length;
  const title = t(
    door ? 'venueSmartCameras.cameras.detail.line' : 'venueSmartCameras.cameras.detail.zones',
  );
  let state: string;
  if (door)
    state = t(
      camera.counting_line
        ? 'venueSmartCameras.cameras.detail.lineSet'
        : 'venueSmartCameras.cameras.detail.lineMissing',
    );
  else
    state =
      zones > 0
        ? t('venueSmartCameras.cameras.detail.zonesSet', { vars: { count: zones } })
        : t('venueSmartCameras.cameras.detail.zonesMissing');
  return (
    <SurfaceCard
      testID="venue-smart-camera-setup"
      role="button"
      aria-label={`${title}. ${state}`}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      flexDirection="row"
      alignItems="center"
      gap={14}
    >
      <MaterialIcons name={door ? 'linear-scale' : 'table-restaurant'} size={26} color={accent} />
      <YStack flex={1} gap={2}>
        <Text fontSize={16} fontWeight="700" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {state}
        </Text>
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </SurfaceCard>
  );
}

function CameraBody({ id }: Readonly<{ id: string }>) {
  const navigation = useNavigation<Navigation>();
  const camera = useCamera(id);
  useReloadOnReturn(camera.retry);
  const data = camera.data;
  return (
    <LoadStates state={camera} testID="venue-smart-camera">
      {data ? (
        <YStack gap={16}>
          <Text role="heading" fontSize={22} fontWeight="700" color="$color">
            {data.name}
          </Text>
          <CameraSummaryCard camera={data} onSaved={camera.setData} onReload={camera.retry} />
          <SetupRow
            camera={data}
            onOpen={() =>
              navigation.navigate(
                data.purpose === VenueCameraPurpose.Entry
                  ? 'VenueSmartCameraLine'
                  : 'VenueSmartTableZones',
                { id },
              )
            }
          />
          <CameraSettingsCard camera={data} onSaved={camera.setData} />
          <CameraManage
            camera={data}
            onSaved={camera.setData}
            onDeleted={() => navigation.goBack()}
          />
        </YStack>
      ) : null}
    </LoadStates>
  );
}

/** Venue Smart: one camera — its state, its line or zones, how its AI runs, rename and delete. */
export function CameraDetailScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartCamera'>>();
  return (
    <VenueSmartPage
      title={t('venueSmartCameras.cameras.detail.title')}
      testID="venue-smart-camera-screen"
      on={anyVenueCameraOn(isOn)}
    >
      {() => <CameraBody id={params.id} />}
    </VenueSmartPage>
  );
}
