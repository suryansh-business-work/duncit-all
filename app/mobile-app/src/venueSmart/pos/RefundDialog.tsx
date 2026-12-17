import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { REASON_MAX } from './amountRules';
import { ChoiceChips } from './ChoiceChips';
import { money, toPaise } from './money';
import { VsPosRequestRefundDocument } from './mutations';
import { refundable, refundMethods, refundSchema, type RefundValues } from './refund';
import { usePosRequest } from './usePosRequest';
import type { PosWrite } from './usePosWrite';

interface Props {
  bill: VsPosBillFragment;
  write: PosWrite;
  onClose: () => void;
  onDone: (next: VsPosBillFragment) => void;
}

/** Ask for money back on a paid bill: how much, why and how. It then waits for a manager. */
export function RefundDialog({ bill, write, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const max = refundable(bill);
  const methods = refundMethods(bill);
  const schema = useMemo(() => refundSchema(t, max), [t, max]);
  const { control, handleSubmit, setValue } = useForm<RefundValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: String(Math.floor(max / 100)), reason: '', method: methods[0] },
  });
  const method = useWatch({ control, name: 'method' });

  const submit = handleSubmit((values) => {
    const amount = toPaise(values.amount);
    return write.run(
      `refund:${bill.id}:${amount}:${values.method}`,
      (opId) =>
        request(VsPosRequestRefundDocument, {
          input: {
            order_id: bill.id,
            client_op_id: opId,
            amount_paise: amount,
            reason: values.reason,
            method: values.method,
          },
        }),
      (data) => onDone(data.requestVenuePosRefund),
    );
  });

  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-refund"
      title={t('venueSmartPos.refund.title')}
      subtitle={t('venueSmartPos.refund.body', { vars: { amount: money(max) } })}
      confirmLabel={t('venueSmartPos.refund.send')}
      onConfirm={() => fireAndForget(submit())}
      busy={write.busy !== null}
      error={write.error}
    >
      <YStack gap={14}>
        <FormTextField
          control={control}
          name="amount"
          label={t('venueSmartPos.refund.amount')}
          keyboardType="number-pad"
          digitsOnly
          required
        />
        <FormTextField
          control={control}
          name="reason"
          label={t('venueSmartPos.refund.reason')}
          maxLength={REASON_MAX}
          required
        />
        <ChoiceChips
          testID="pos-refund-method"
          label={t('venueSmartPos.refund.method')}
          choices={methods.map((value) => ({
            value,
            label: t(`venueSmartPos.refundMethod.${value}`),
          }))}
          picked={[method]}
          onPick={(value) => setValue('method', value)}
        />
      </YStack>
    </ActionDialog>
  );
}
