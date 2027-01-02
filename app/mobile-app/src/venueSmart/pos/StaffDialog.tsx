import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormTextField } from '@/components/FormTextField';
import type { VsPosStaffMemberFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { ActionRow } from './ActionRow';
import { ChoiceChips } from './ChoiceChips';
import { VsPosRemoveStaffDocument, VsPosSaveStaffDocument } from './mutations';
import { SETUP_LIMITS, STAFF_ROLES, staffSchema, type StaffValues } from './setupForms';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

interface Props {
  venueId: string;
  /** The person to change, or null to add one. */
  person: VsPosStaffMemberFragment | null;
  onClose: () => void;
  onSaved: () => void;
  onSetPin: (person: VsPosStaffMemberFragment) => void;
}

/** Add a person or change their name and role; set their PIN or switch them off. */
export function StaffDialog({ venueId, person, onClose, onSaved, onSetPin }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('saveStaff');
  const [removing, setRemoving] = useState<VsPosStaffMemberFragment | null>(null);
  const schema = useMemo(() => staffSchema(t), [t]);
  const { control, handleSubmit, setValue } = useForm<StaffValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: person?.name ?? '', role: person?.role ?? STAFF_ROLES[0] },
  });
  const role = useWatch({ control, name: 'role' });

  const submit = handleSubmit((values) =>
    write.run(
      `staff:${person?.id ?? 'new'}`,
      () =>
        request(VsPosSaveStaffDocument, {
          venue_id: venueId,
          input: {
            ...(person ? { staff_id: person.id } : {}),
            name: values.name.trim(),
            role: values.role,
          },
        }),
      () => onSaved(),
    ),
  );
  const remove = (id: string) =>
    write.run(
      `remove:${id}`,
      () => request(VsPosRemoveStaffDocument, { venue_id: venueId, staff_id: id }),
      () => onSaved(),
    );

  return (
    <>
      <ActionDialog
        open={removing === null}
        onClose={onClose}
        testID="pos-staff-form"
        title={t(person ? 'venueSmartPos.staff.editTitle' : 'venueSmartPos.staff.addTitle')}
        confirmLabel={t('venueSmartPos.common.save')}
        onConfirm={() => fireAndForget(submit())}
        busy={write.busy !== null}
        error={write.error}
      >
        <YStack gap={12}>
          <FormTextField
            control={control}
            name="name"
            label={t('venueSmartPos.staff.name')}
            maxLength={SETUP_LIMITS.staffName}
            required
          />
          <ChoiceChips
            testID="pos-staff-role"
            label={t('venueSmartPos.staff.role')}
            choices={STAFF_ROLES.map((value) => ({
              value,
              label: t(`venueSmartPos.role.${value}`),
            }))}
            picked={[role]}
            onPick={(value) => setValue('role', value)}
          />
          {person ? (
            <YStack>
              <ActionRow
                testID="pos-staff-pin"
                icon="password"
                label={t(
                  person.pin_set ? 'venueSmartPos.staff.changePin' : 'venueSmartPos.staff.setPin',
                )}
                onPress={() => onSetPin(person)}
              />
              {person.active ? (
                <ActionRow
                  testID="pos-staff-remove"
                  icon="person-off"
                  label={t('venueSmartPos.staff.remove')}
                  danger
                  onPress={() => setRemoving(person)}
                />
              ) : null}
            </YStack>
          ) : null}
        </YStack>
      </ActionDialog>
      {removing ? (
        <ConfirmDialog
          open
          testID="pos-staff-remove-confirm"
          title={t('venueSmartPos.staff.removeTitle', { vars: { name: removing.name } })}
          message={t('venueSmartPos.staff.removeBody')}
          confirmLabel={t('venueSmartPos.staff.remove')}
          cancelLabel={t('venueSmartPos.common.cancel')}
          destructive
          outline
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            setRemoving(null);
            fireAndForget(remove(removing.id));
          }}
        />
      ) : null}
    </>
  );
}
