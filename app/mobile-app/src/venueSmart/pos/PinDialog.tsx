import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import type { VsPosStaffMemberFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { VsPosSetPinDocument } from './mutations';
import { PIN_MAX } from './pinRules';
import { pinFormSchema, type PinValues } from './setupForms';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

interface Props {
  venueId: string;
  person: VsPosStaffMemberFragment;
  onClose: () => void;
  onSaved: () => void;
}

/** Set or change a person's PIN (also clears a lock). The PIN goes to the server only, never to a log. */
export function PinDialog({ venueId, person, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('setPin');
  const schema = useMemo(() => pinFormSchema(t), [t]);
  const { control, handleSubmit } = useForm<PinValues>({
    resolver: zodResolver(schema),
    defaultValues: { pin: '', again: '' },
  });

  const submit = handleSubmit((values) =>
    write.run(
      `pin:${person.id}`,
      () =>
        request(VsPosSetPinDocument, {
          venue_id: venueId,
          input: { staff_id: person.id, pin: values.pin },
        }),
      () => onSaved(),
    ),
  );

  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-pin"
      title={t('venueSmartPos.pin.title', { vars: { name: person.name } })}
      subtitle={t('venueSmartPos.pin.body')}
      confirmLabel={t('venueSmartPos.pin.save')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <YStack gap={14}>
        <FormTextField
          control={control}
          name="pin"
          label={t('venueSmartPos.pin.new')}
          keyboardType="number-pad"
          digitsOnly
          secureTextEntry
          maxLength={PIN_MAX}
          required
        />
        <FormTextField
          control={control}
          name="again"
          label={t('venueSmartPos.pin.again')}
          keyboardType="number-pad"
          digitsOnly
          secureTextEntry
          maxLength={PIN_MAX}
          required
        />
      </YStack>
    </ActionDialog>
  );
}
