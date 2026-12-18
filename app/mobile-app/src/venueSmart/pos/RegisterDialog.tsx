import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { VsPosSaveRegisterDocument } from './mutations';
import { RegisterDeviceFields } from './RegisterDeviceFields';
import {
  registerDefaults,
  registerSchema,
  SETUP_LIMITS,
  toRegisterInput,
  type RegisterValues,
} from './setupForms';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

interface Props {
  venueId: string;
  /** The till to change, or null to add one. */
  register: VsPosRegisterFragment | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Add a till or change its name, place, whether it is in use, whether it asks for a manager's PIN, and its printer and card machine. */
export function RegisterDialog({ venueId, register, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('saveRegister');
  const schema = useMemo(() => registerSchema(t), [t]);
  const { control, handleSubmit, setValue } = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: registerDefaults(register),
  });
  const [active, managerApproval, barcodeScanner] = useWatch({
    control,
    name: ['active', 'managerApproval', 'barcodeScanner'],
  });

  const submit = handleSubmit((values) =>
    write.run(
      `register:${register?.id ?? 'new'}`,
      () =>
        request(VsPosSaveRegisterDocument, {
          venue_id: venueId,
          input: toRegisterInput(register?.id ?? null, values),
        }),
      () => onSaved(),
    ),
  );

  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-register-form"
      title={t(register ? 'venueSmartPos.register.editTitle' : 'venueSmartPos.register.addTitle')}
      confirmLabel={t('venueSmartPos.common.save')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <YStack gap={14}>
        <FormTextField
          control={control}
          name="name"
          label={t('venueSmartPos.register.name')}
          hint={t('venueSmartPos.register.nameHint')}
          maxLength={SETUP_LIMITS.registerName}
          required
        />
        <FormTextField
          control={control}
          name="location"
          label={t('venueSmartPos.register.location')}
          maxLength={SETUP_LIMITS.registerLocation}
        />
        <ToggleRow
          testID="pos-register-approval"
          label={t('venueSmartPos.register.approval')}
          hint={t('venueSmartPos.register.approvalHint')}
          value={managerApproval}
          onChange={(next) => setValue('managerApproval', next)}
        />
        <ToggleRow
          testID="pos-register-scanner"
          label={t('venueSmartPos.register.scanner')}
          hint={t('venueSmartPos.register.scannerHint')}
          value={barcodeScanner}
          onChange={(next) => setValue('barcodeScanner', next)}
        />
        {register ? (
          <ToggleRow
            testID="pos-register-active"
            label={t('venueSmartPos.register.active')}
            hint={t('venueSmartPos.register.activeHint')}
            value={active}
            onChange={(next) => setValue('active', next)}
          />
        ) : null}
        <RegisterDeviceFields control={control} setValue={setValue} />
      </YStack>
    </ActionDialog>
  );
}
