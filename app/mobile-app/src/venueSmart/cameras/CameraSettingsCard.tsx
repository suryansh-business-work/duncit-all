import { Text, YStack } from 'tamagui';
import { VENUE_CAMERA_SPEEDS, VENUE_CAMERA_SWITCHES } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import type { VenueCameraSettingsInput } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { SetVenueSmartCameraSettingsDocument } from './queries';
import type { CameraDetail } from './useCameras';

/**
 * How the camera's AI runs on its phone, as a short list with the server's
 * defaults: how often it looks, and four switches in plain words. Each change
 * saves at once.
 */
export function CameraSettingsCard({
  camera,
  onSaved,
}: Readonly<{ camera: CameraDetail; onSaved: (next: CameraDetail) => void }>) {
  const { t } = useTranslation();
  const action = useVenueSmartAction('cameraSettings', t('venueSmartCameras.common.saveFailed'));
  const settings = camera.settings;

  const save = async (change: Partial<VenueCameraSettingsInput>) => {
    const next = { ...settings, ...change };
    const saved = await action.run(() =>
      graphqlRequest(
        SetVenueSmartCameraSettingsDocument,
        { id: camera.id, settings: next },
        { auth: true },
      ),
    );
    if (saved) onSaved(saved.setVenueCameraSettings);
  };

  return (
    <SurfaceCard testID="venue-smart-camera-settings" gap={12}>
      <YStack gap={4}>
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {t('venueSmartCameras.cameras.settings.title')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('venueSmartCameras.cameras.settings.hint')}
        </Text>
      </YStack>
      <StatementChoice
        testID="venue-smart-camera-speed"
        label={t('venueSmartCameras.cameras.settings.speed')}
        options={VENUE_CAMERA_SPEEDS.map((speed) => ({
          value: String(speed.fps),
          label: t(speed.labelKey),
        }))}
        value={String(settings.fps)}
        disabled={action.busy}
        onChange={(value) => void save({ fps: Number(value) })}
      />
      {VENUE_CAMERA_SWITCHES.map((item) => (
        <ToggleRow
          key={item.key}
          testID={`venue-smart-camera-setting-${item.key}`}
          label={t(item.labelKey)}
          hint={t(item.hintKey)}
          value={settings[item.key]}
          disabled={action.busy}
          onChange={(value) => void save({ [item.key]: value })}
        />
      ))}
      <ActionError message={action.error} testID="venue-smart-camera-settings-error" />
    </SurfaceCard>
  );
}
