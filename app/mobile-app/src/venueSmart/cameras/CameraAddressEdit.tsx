import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, YStack } from 'tamagui';
import {
  makeVenueCameraAddressSchema,
  readdressedVenueCameraInput,
  venueCameraAddressDefaults,
} from '@duncit/forms/schemas';
import { isVenueNetworkCameraKind } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import type { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import { rememberCameraSignIn } from '@/venueSmart/cameras/cameraSignIn';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import type { AddCameraValues } from './cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS, cameraSignInSchema } from './cameraSignIn.types';
import { ManageRow } from './ManageRow';
import { NetworkFields } from './NetworkFields';
import { SaveVenueSmartCameraDocument } from './queries';
import type { CameraDetail } from './useCameras';

interface Props {
  camera: CameraDetail;
  onSaved: (next: CameraDetail) => void;
}

/**
 * A network camera that moved, or got a new address: the add form's own
 * address fields (search, sign-in and stream check where this phone can), then
 * the camera saved where it now is. Its line, zones and counts stay. A sign-in
 * typed here is kept on this phone under the new address (Venue Studio).
 */
export function CameraAddressEdit({ camera, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const action = useVenueSmartAction('readdressCamera', t('venueSmartCameras.common.saveFailed'));
  const schema = useMemo(
    () =>
      makeVenueCameraAddressSchema<VenueCameraKind, VenueCameraPurpose>(t).and(cameraSignInSchema),
    [t],
  );
  const defaults = (): AddCameraValues => ({
    ...venueCameraAddressDefaults(camera),
    ...CAMERA_SIGN_IN_DEFAULTS,
  });
  const { control, handleSubmit, setValue, reset } = useForm<AddCameraValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults(),
  });
  if (!isVenueNetworkCameraKind(camera.kind)) return null;

  const close = () => {
    setOpen(false);
    action.clear();
    reset(defaults());
  };
  const save = handleSubmit(async (values) => {
    const saved = await action.run(async () => {
      if (!(await rememberCameraSignIn(values))) {
        throw new Error(t('venueSmartCameras.cameras.form.signInNotKept'));
      }
      return graphqlRequest(
        SaveVenueSmartCameraDocument,
        { input: readdressedVenueCameraInput(camera, values) },
        { auth: true },
      );
    });
    if (!saved) return;
    setOpen(false);
    onSaved(saved.saveVenueCameraSource);
  });

  return (
    <>
      <ManageRow
        testID="venue-smart-camera-address"
        icon="lan"
        title={t('venueSmartCameras.cameras.detail.changeAddress')}
        subtitle={t('venueSmartCameras.cameras.detail.changeAddressHint')}
        onPress={() => setOpen(true)}
      />
      <DuncitDialog
        open={open}
        onClose={close}
        testID="venue-smart-camera-address-dialog"
        title={t('venueSmartCameras.cameras.detail.changeAddress')}
        closeLabel={t('venueSmartCameras.common.close')}
        showCloseButton={false}
        footer={
          <ConfirmFooter
            cancelLabel={t('venueSmartCameras.common.cancel')}
            confirmLabel={t('venueSmartCameras.common.save')}
            busy={action.busy}
            destructive={false}
            cancelTestID="venue-smart-camera-address-cancel"
            confirmTestID="venue-smart-camera-address-save"
            onCancel={close}
            onConfirm={() => void save()}
          />
        }
      >
        <YStack gap={12}>
          <Text fontSize={13} color="$muted">
            {t('venueSmartCameras.cameras.detail.changeAddressHint')}
          </Text>
          <NetworkFields control={control} setValue={setValue} kind={camera.kind} />
          <ActionError message={action.error} testID="venue-smart-camera-address-error" />
        </YStack>
      </DuncitDialog>
    </>
  );
}
