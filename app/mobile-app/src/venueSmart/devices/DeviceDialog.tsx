import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';
import {
  makeVenueDeviceNameSchema,
  VENUE_DEVICE_NAME_MAX,
  type VenueDeviceNameValues,
} from '@duncit/forms/schemas';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import type { VenueDeviceRole } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceRows } from './ChoiceRows';
import { deviceRoleOptions, type VenueSmartDevice } from './deviceRoles';
import { ActionError } from './LoadStates';
import {
  RenameVenueSmartDeviceDocument,
  RevokeVenueSmartDeviceDocument,
  SetVenueSmartDeviceRoleDocument,
} from './queries';
import { useVenueSmartAction } from './useVenueSmartAction';

interface Props {
  device: VenueSmartDevice | null;
  onClose: () => void;
  /** Something changed on the server: the list reloads. */
  onChanged: () => void;
}

/**
 * One device's options: rename it, change what it does (it takes effect on
 * its next call), or remove it for good after a confirmation.
 */
export function DeviceDialog({ device, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger } = useThemeColors();
  const [confirming, setConfirming] = useState(false);
  const action = useVenueSmartAction('manageDevice', t('venueSmartCameras.common.saveFailed'));
  const schema = useMemo(() => makeVenueDeviceNameSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<VenueDeviceNameValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: device?.name ?? '' },
  });
  useEffect(() => reset({ name: device?.name ?? '' }), [device, reset]);

  if (!device) return null;
  const vars = { device_id: device.id };
  const done = (result: unknown) => {
    if (result === null) return;
    onChanged();
    onClose();
  };

  const rename = handleSubmit(async ({ name }) =>
    done(
      await action.run(() =>
        graphqlRequest(
          RenameVenueSmartDeviceDocument,
          { ...vars, name: name.trim() },
          { auth: true },
        ),
      ),
    ),
  );
  const setRole = async (role: VenueDeviceRole) =>
    done(
      await action.run(() =>
        graphqlRequest(SetVenueSmartDeviceRoleDocument, { ...vars, role }, { auth: true }),
      ),
    );
  const remove = async () => {
    const removed = await action.run(() =>
      graphqlRequest(RevokeVenueSmartDeviceDocument, vars, { auth: true }),
    );
    setConfirming(false);
    done(removed);
  };

  // One dialog at a time: a confirmation stacked on a sheet is unreliable on iOS.
  if (confirming) {
    return (
      <ConfirmDialog
        open
        testID="venue-smart-device-remove-confirm"
        title={t('venueSmartCameras.devices.removeTitle', { vars: { name: device.name } })}
        message={t('venueSmartCameras.devices.removeBody')}
        confirmLabel={t('venueSmartCameras.devices.remove')}
        cancelLabel={t('venueSmartCameras.common.cancel')}
        destructive
        busy={action.busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    );
  }

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="venue-smart-device-dialog"
      title={device.name}
      closeLabel={t('venueSmartCameras.common.close')}
      dismissOnBackdrop={!action.busy}
    >
      <YStack gap={16}>
        <FormTextField
          control={control}
          name="name"
          label={t('venueSmartCameras.devices.form.name')}
          maxLength={VENUE_DEVICE_NAME_MAX}
          required
        />
        <DuncitButton
          testID="venue-smart-device-rename"
          label={t('venueSmartCameras.devices.rename')}
          variant="soft"
          loading={action.busy}
          onPress={() => void rename()}
        />
        <ChoiceRows
          testID="venue-smart-device-role"
          label={t('venueSmartCameras.devices.form.role')}
          options={deviceRoleOptions(t)}
          value={device.role}
          onChange={(role) => void setRole(role)}
        />
        <ActionError message={action.error} testID="venue-smart-device-error" />
        <DuncitButton
          testID="venue-smart-device-remove"
          label={t('venueSmartCameras.devices.remove')}
          variant="outline"
          tone="danger"
          icon={<MaterialIcons name="delete-outline" size={18} color={danger} />}
          onPress={() => setConfirming(true)}
        />
      </YStack>
    </DuncitDialog>
  );
}
