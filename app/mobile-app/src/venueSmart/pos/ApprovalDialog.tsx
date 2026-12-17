import { useCallback, useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceChips } from './ChoiceChips';
import { ErrorLine } from './PosBits';
import { PosStates } from './PosStates';
import { approvalSchema, PIN_MAX, type ApprovalValues } from './pinRules';
import { VsPosStaffDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import type { PosWrite } from './usePosWrite';

const EMPTY: ApprovalValues = { staff_id: '', pin: '' };

/**
 * The PIN step, shown only when the server asks for it: pick who approves,
 * type their PIN, and the same write runs again with the same op id. The PIN
 * is checked on the server and never kept or logged here.
 */
export function ApprovalDialog({ venueId, write }: Readonly<{ venueId: string; write: PosWrite }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const open = write.ask !== null;
  const roles = write.ask?.roles;
  const fetcher = useCallback(
    async () => (await request(VsPosStaffDocument, { venue_id: venueId })).venueStaffMembers,
    [request, venueId],
  );
  const staff = usePosLoad(open ? fetcher : null, 'approvalStaff');
  const schema = useMemo(() => approvalSchema(t), [t]);
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ApprovalValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const picked = useWatch({ control, name: 'staff_id' });

  useEffect(() => {
    if (open) reset(EMPTY);
  }, [open, reset]);

  const submit = handleSubmit((values) => write.approve(values));
  const busy = write.busy !== null;

  return (
    <DuncitDialog
      open={open}
      onClose={write.cancelApproval}
      testID="pos-approval"
      title={t('venueSmartPos.approval.title')}
      subtitle={t('venueSmartPos.approval.body')}
      closeLabel={t('venueSmartPos.common.close')}
      dismissOnBackdrop={!busy}
      footer={
        <DuncitButton
          testID="pos-approval-submit"
          label={t('venueSmartPos.approval.submit')}
          fullWidth
          loading={busy}
          onPress={() => fireAndForget(submit())}
        />
      }
    >
      <PosStates load={staff} testID="pos-approval-staff">
        {(people) => {
          const allowed = people.filter(
            (person) => person.active && person.pin_set && roles?.includes(person.role),
          );
          if (allowed.length === 0) {
            return (
              <Text testID="pos-approval-nobody" fontSize={15} color="$muted">
                {t('venueSmartPos.approval.nobody')}
              </Text>
            );
          }
          return (
            <YStack gap={14}>
              <ChoiceChips
                testID="pos-approval-person"
                label={t('venueSmartPos.approval.who')}
                choices={allowed.map((person) => ({ value: person.id, label: person.name }))}
                picked={[picked]}
                onPick={(id) => setValue('staff_id', id, { shouldValidate: true })}
              />
              <ErrorLine testID="pos-approval-person-error" message={errors.staff_id?.message} />
              <FormTextField
                control={control}
                name="pin"
                label={t('venueSmartPos.approval.pin')}
                keyboardType="number-pad"
                digitsOnly
                secureTextEntry
                maxLength={PIN_MAX}
                required
              />
              <ErrorLine testID="pos-approval-error" message={write.ask?.error} />
            </YStack>
          );
        }}
      </PosStates>
    </DuncitDialog>
  );
}
