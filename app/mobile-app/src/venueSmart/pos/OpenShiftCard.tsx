import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, YStack } from 'tamagui';
import { z } from 'zod';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { optionalRupees } from './amountRules';
import { ApprovalDialog } from './ApprovalDialog';
import { rupeesToPaise } from './money';
import { VsPosOpenShiftDocument } from './mutations';
import { OpeningChecks } from './OpeningChecks';
import { ErrorLine } from './PosBits';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

/** Who may open a till (venuePos.constants POS_TILL_ROLES). */
const TILL_ROLES = ['CASHIER', 'MANAGER'] as const;

interface Props {
  venueId: string;
  register: VsPosRegisterFragment;
  onOpened: () => Promise<void>;
}

/** "Start your shift": the cash in the drawer (empty = what the last shift counted), then Open register. */
export function OpenShiftCard({ venueId, register, onOpened }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('openShift');
  const schema = useMemo(() => z.object({ cash: optionalRupees(t) }), [t]);
  const { control, handleSubmit } = useForm<{ cash: string }>({
    resolver: zodResolver(schema),
    defaultValues: { cash: '' },
  });

  const submit = handleSubmit((values) => {
    const cash = rupeesToPaise(values.cash);
    return write.run(
      `open:${register.id}:${values.cash}`,
      (opId, approval) =>
        request(VsPosOpenShiftDocument, {
          input: {
            register_id: register.id,
            client_op_id: opId,
            opening_cash_paise: cash,
            cashier: approval,
          },
        }),
      () => fireAndForget(onOpened()),
      TILL_ROLES,
    );
  });

  return (
    <SurfaceCard testID="pos-open-shift" gap={16}>
      <YStack gap={4}>
        <Text fontSize={20} fontWeight="700" color="$color" role="heading">
          {t('venueSmartPos.shift.startTitle')}
        </Text>
        <Text fontSize={14} color="$muted">
          {t('venueSmartPos.shift.startHint', { vars: { register: register.name } })}
        </Text>
      </YStack>
      <OpeningChecks venueId={venueId} register={register} />
      <FormTextField
        control={control}
        name="cash"
        label={t('venueSmartPos.shift.openingCash')}
        hint={t('venueSmartPos.shift.openingCashHint')}
        keyboardType="number-pad"
        digitsOnly
      />
      <ErrorLine testID="pos-open-shift-error" message={write.error} />
      <DuncitButton
        testID="pos-open-shift-submit"
        label={t('venueSmartPos.shift.open')}
        size="lg"
        fullWidth
        loading={write.busy !== null}
        onPress={() => fireAndForget(submit())}
      />
      <ApprovalDialog venueId={venueId} write={write} />
    </SurfaceCard>
  );
}
