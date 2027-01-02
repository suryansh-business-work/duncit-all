import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import {
  makeVenueCameraNameSchema,
  VENUE_CAMERA_TEXT_MAX,
  type VenueCameraNameValues,
} from '@duncit/forms/schemas';
import { renamedVenueCameraInput } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import { forgetCameraSignIn } from '@/venueSmart/cameras/cameraSignIn';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { CameraAddressEdit } from './CameraAddressEdit';
import { ManageRow } from './ManageRow';
import { DeleteVenueSmartCameraDocument, SaveVenueSmartCameraDocument } from './queries';
import type { CameraDetail } from './useCameras';

interface Props {
  camera: CameraDetail;
  onSaved: (next: CameraDetail) => void;
  /** The camera is gone: leave its page. */
  onDeleted: () => void;
}

/** Rename the camera, change a network camera's address, or take it away (its counts stay in the reports) after a confirmation. */
export function CameraManage({ camera, onSaved, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger } = useThemeColors();
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const action = useVenueSmartAction('manageCamera', t('venueSmartCameras.common.saveFailed'));
  const schema = useMemo(() => makeVenueCameraNameSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<VenueCameraNameValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: camera.name },
  });
  const close = () => {
    setDialog(null);
    action.clear();
    reset({ name: camera.name });
  };

  const rename = handleSubmit(async ({ name }) => {
    const input = renamedVenueCameraInput(camera, name.trim());
    const saved = await action.run(() =>
      graphqlRequest(SaveVenueSmartCameraDocument, { input }, { auth: true }),
    );
    if (!saved) return;
    setDialog(null);
    onSaved(saved.saveVenueCameraSource);
  });
  const remove = async () => {
    const removed = await action.run(() =>
      graphqlRequest(DeleteVenueSmartCameraDocument, { id: camera.id }, { auth: true }),
    );
    if (!removed) return;
    // A network camera's sign-in leaves this phone with it (Venue Studio).
    await forgetCameraSignIn(camera);
    onDeleted();
  };

  return (
    <YStack gap={12}>
      <SurfaceCard padding={0} overflow="hidden">
        <ManageRow
          testID="venue-smart-camera-rename"
          icon="edit"
          title={t('venueSmartCameras.cameras.detail.rename')}
          subtitle={camera.name}
          onPress={() => setDialog('rename')}
        />
        <CameraAddressEdit camera={camera} onSaved={onSaved} />
      </SurfaceCard>
      <DuncitButton
        testID="venue-smart-camera-delete"
        label={t('venueSmartCameras.cameras.detail.delete')}
        variant="outline"
        tone="danger"
        icon={<MaterialIcons name="delete-outline" size={18} color={danger} />}
        fullWidth
        onPress={() => setDialog('delete')}
      />
      <DuncitDialog
        open={dialog === 'rename'}
        onClose={close}
        testID="venue-smart-camera-rename-dialog"
        title={t('venueSmartCameras.cameras.detail.rename')}
        closeLabel={t('venueSmartCameras.common.close')}
        showCloseButton={false}
        footer={
          <ConfirmFooter
            cancelLabel={t('venueSmartCameras.common.cancel')}
            confirmLabel={t('venueSmartCameras.common.save')}
            busy={action.busy}
            destructive={false}
            cancelTestID="venue-smart-camera-rename-cancel"
            confirmTestID="venue-smart-camera-rename-save"
            onCancel={close}
            onConfirm={() => void rename()}
          />
        }
      >
        <YStack gap={12}>
          <FormTextField
            control={control}
            name="name"
            label={t('venueSmartCameras.cameras.form.name')}
            maxLength={VENUE_CAMERA_TEXT_MAX}
            required
          />
          <ActionError message={action.error} testID="venue-smart-camera-rename-error" />
        </YStack>
      </DuncitDialog>
      <ConfirmDialog
        open={dialog === 'delete'}
        testID="venue-smart-camera-delete-confirm"
        title={t('venueSmartCameras.cameras.detail.deleteTitle', { vars: { name: camera.name } })}
        message={action.error ?? t('venueSmartCameras.cameras.detail.deleteBody')}
        confirmLabel={t('venueSmartCameras.cameras.detail.delete')}
        cancelLabel={t('venueSmartCameras.common.cancel')}
        destructive
        outline
        busy={action.busy}
        onConfirm={() => void remove()}
        onCancel={close}
      />
    </YStack>
  );
}
