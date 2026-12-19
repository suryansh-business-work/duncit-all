import { Alert, Stack } from '@mui/material';
import type { VenueCameraPurpose } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import Busy from '../common/Busy';
import { useFloorCopy } from '../common/copy';
import PairingCodePanel from '../devices/PairingCodePanel';
import { usePairCamera } from './usePairCamera';

interface Props {
  venueId: string;
  purpose: VenueCameraPurpose;
  /** The phone joined: its camera, already set up. */
  onJoined: (cameraId: string) => void;
  /** Pick a phone that joined earlier instead. */
  onUseAdded: () => void;
}

/** The last step for "Another phone": one QR. The phone that scans it joins as this camera, and its page opens here by itself. */
export default function PairCameraStep({ venueId, purpose, onJoined, onUseAdded }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { code, busy, error, renew } = usePairCamera(venueId, purpose, onJoined);
  return (
    <Stack spacing={1.5} data-testid="pair-camera">
      {code ? <PairingCodePanel key={code.code} pairing={code} waiting /> : null}
      {busy && !code ? <Busy testId="pair-camera" /> : null}
      {error ? (
        <Alert severity="error" role="alert" data-testid="pair-camera-error">
          {error}
        </Alert>
      ) : null}
      <DuncitButton variant="outlined" disabled={busy} onClick={renew} data-testid="pair-camera-new">
        {t('venueSmartCameras.devices.pair.newCode')}
      </DuncitButton>
      <DuncitButton onClick={onUseAdded} data-testid="pair-camera-added">
        {t('venueSmartCameras.cameras.add.useAdded')}
      </DuncitButton>
    </Stack>
  );
}
