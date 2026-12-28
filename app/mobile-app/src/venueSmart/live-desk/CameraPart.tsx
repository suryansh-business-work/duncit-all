import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { firstLiveCamera } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useCameras } from '../cameras/useCameras';
import { LoadStates } from '../devices/LoadStates';
import { LiveCard } from '../live/LiveCard';
import { keepingLast } from './deskState';

/** The venue's live camera, with a choice of the others; or a way to add one when there is none. */
export function CameraPart({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const cameras = useCameras(venueId);
  const list = cameras.data ?? [];
  return (
    <LoadStates state={keepingLast(cameras)} testID="live-desk-camera">
      {firstLiveCamera(list) ? (
        <LiveCard cameras={list} />
      ) : (
        <EmptyState
          testID="live-desk-camera-empty"
          icon="videocam"
          title={t('venueSmartWebFloor.liveDesk.camera.emptyTitle')}
          hint={t('venueSmartWebFloor.liveDesk.camera.emptyHint')}
          actionLabel={t('venueSmartWebFloor.liveDesk.camera.open')}
          onAction={() => navigation.navigate('VenueSmartCameras')}
          actionTestID="live-desk-camera-open"
        />
      )}
    </LoadStates>
  );
}
