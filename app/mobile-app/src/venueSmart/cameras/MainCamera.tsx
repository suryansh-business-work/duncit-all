import { Text, YStack } from 'tamagui';
import { mainVenueCameraInput } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { SaveVenueSmartCameraDocument } from './queries';
import type { CameraDetail } from './useCameras';

/** Whether a door's visitor numbers come from this camera, and the one button that makes it so. */
export function MainCamera({
  camera,
  onSaved,
}: Readonly<{ camera: CameraDetail; onSaved: (next: CameraDetail) => void }>) {
  const { t } = useTranslation();
  const action = useVenueSmartAction('mainCamera', t('venueSmartCameras.common.saveFailed'));
  const makeMain = async () => {
    const saved = await action.run(() =>
      graphqlRequest(
        SaveVenueSmartCameraDocument,
        { input: mainVenueCameraInput(camera) },
        { auth: true },
      ),
    );
    if (saved) onSaved(saved.saveVenueCameraSource);
  };
  return (
    <YStack gap={8}>
      <Text testID="venue-smart-main-camera" role="status" fontSize={14} color="$color">
        {t(
          camera.is_primary
            ? 'venueSmartCameras.cameras.line.main'
            : 'venueSmartCameras.cameras.line.notMain',
          { vars: { door: camera.area || camera.name } },
        )}
      </Text>
      {camera.is_primary ? null : (
        <DuncitButton
          testID="venue-smart-make-main"
          label={t('venueSmartCameras.cameras.line.makeMain')}
          variant="outline"
          fullWidth
          loading={action.busy}
          onPress={() => void makeMain()}
        />
      )}
      <ActionError message={action.error} testID="venue-smart-main-camera-error" />
    </YStack>
  );
}
