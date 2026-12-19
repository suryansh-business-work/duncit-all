import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { LoadingIndicator } from '@/components/LoadingIndicator';
import type { VenueCameraPurpose } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionError } from '../devices/LoadStates';
import { PairingCodeView } from '../devices/PairingCodeView';
import { usePairCamera } from './usePairCamera';

/**
 * The last step for "Another phone": one QR. The phone that scans it joins as
 * this camera, already set up, and its page opens here by itself. A phone that
 * joined earlier can still be picked by hand.
 */
export function PairCameraStep({
  venueId,
  purpose,
  onJoined,
  onUseAdded,
}: Readonly<{
  venueId: string;
  purpose: VenueCameraPurpose;
  onJoined: (cameraId: string) => void;
  onUseAdded: () => void;
}>) {
  const { t } = useTranslation();
  const { code, busy, error, renew } = usePairCamera(venueId, purpose, onJoined);
  return (
    <YStack gap={16} testID="venue-smart-pair-camera">
      {code ? <PairingCodeView pairing={code} waiting /> : null}
      {busy && !code ? <LoadingIndicator testID="venue-smart-pair-camera-loading" /> : null}
      <ActionError message={error} testID="venue-smart-pair-camera-error" />
      <DuncitButton
        testID="venue-smart-pair-camera-new"
        label={t('venueSmartCameras.devices.pair.newCode')}
        variant="outline"
        fullWidth
        loading={busy}
        onPress={renew}
      />
      <DuncitButton
        testID="venue-smart-pair-camera-added"
        label={t('venueSmartCameras.cameras.add.useAdded')}
        variant="ghost"
        fullWidth
        onPress={onUseAdded}
      />
    </YStack>
  );
}
