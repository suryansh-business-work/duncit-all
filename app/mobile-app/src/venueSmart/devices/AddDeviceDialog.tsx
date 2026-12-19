import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';
import { makeVenueDeviceNameSchema, VENUE_DEVICE_NAME_MAX } from '@duncit/forms/schemas';
import { z } from 'zod';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import {
  VenueDeviceRole,
  type CreateVenueSmartPairingCodeMutation,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceRows } from './ChoiceRows';
import { deviceRoleOptions, DEVICE_ROLE_COPY } from './deviceRoles';
import { ActionError } from './LoadStates';
import { PairingCodeView } from './PairingCodeView';
import { CreateVenueSmartPairingCodeDocument } from './queries';
import { useVenueSmartAction } from './useVenueSmartAction';

const addSchema = (t: (key: string) => string) =>
  makeVenueDeviceNameSchema(t).extend({ role: z.enum(VenueDeviceRole) });
type PairingCode = CreateVenueSmartPairingCodeMutation['createVenuePairingCode'];
type AddForm = z.input<ReturnType<typeof addSchema>>;

interface Props {
  open: boolean;
  venueId: string;
  /** Closed: the list reloads, a device may have joined meanwhile. */
  onClose: () => void;
}

/**
 * "Add a device": what the new phone or tablet will do and its name, then a
 * big QR (and the six digits behind it) with its countdown and the one line to
 * follow on the other phone. The owner never sees a device's session.
 */
export function AddDeviceDialog({ open, venueId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [code, setCode] = useState<PairingCode | null>(null);
  const action = useVenueSmartAction('createPairingCode', t('venueSmartCameras.common.saveFailed'));
  const schema = useMemo(() => addSchema(t), [t]);
  const defaults: AddForm = {
    role: VenueDeviceRole.Register,
    name: t(DEVICE_ROLE_COPY[VenueDeviceRole.Register].labelKey),
  };
  const { control, handleSubmit, setValue, getFieldState, reset } = useForm<AddForm>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });

  const close = () => {
    setCode(null);
    action.clear();
    reset(defaults);
    onClose();
  };
  const getCode = handleSubmit(async (values) => {
    const input = { venue_id: venueId, role: values.role, device_name: values.name.trim() };
    const made = await action.run(() =>
      graphqlRequest(CreateVenueSmartPairingCodeDocument, { input }, { auth: true }),
    );
    if (made) setCode(made.createVenuePairingCode);
  });

  const footer = (
    <ConfirmFooter
      cancelLabel={t(code ? 'venueSmartCameras.common.done' : 'venueSmartCameras.common.cancel')}
      confirmLabel={t(
        code ? 'venueSmartCameras.devices.pair.newCode' : 'venueSmartCameras.devices.pair.getCode',
      )}
      busy={action.busy}
      destructive={false}
      cancelTestID="venue-smart-add-device-close"
      confirmTestID="venue-smart-add-device-submit"
      onCancel={close}
      onConfirm={() => void getCode()}
    />
  );

  return (
    <DuncitDialog
      open={open}
      onClose={close}
      testID="venue-smart-add-device"
      title={t('venueSmartCameras.devices.add')}
      closeLabel={t('venueSmartCameras.common.close')}
      dismissOnBackdrop={!action.busy}
      showCloseButton={false}
      footer={footer}
    >
      <YStack gap={16}>
        {code ? (
          <PairingCodeView pairing={code} />
        ) : (
          <>
            <Controller
              control={control}
              name="role"
              render={({ field }) => (
                <ChoiceRows
                  testID="venue-smart-add-device-role"
                  label={t('venueSmartCameras.devices.form.role')}
                  options={deviceRoleOptions(t)}
                  value={field.value}
                  onChange={(role) => {
                    field.onChange(role);
                    // An untouched name follows the job, so most owners never type one.
                    if (!getFieldState('name').isDirty)
                      setValue('name', t(DEVICE_ROLE_COPY[role].labelKey));
                  }}
                />
              )}
            />
            <FormTextField
              control={control}
              name="name"
              label={t('venueSmartCameras.devices.form.name')}
              hint={t('venueSmartCameras.devices.form.nameHint')}
              maxLength={VENUE_DEVICE_NAME_MAX}
              required
            />
          </>
        )}
        <ActionError message={action.error} testID="venue-smart-add-device-error" />
      </YStack>
    </DuncitDialog>
  );
}
