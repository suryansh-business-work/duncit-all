import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { usePlanCopy } from '../../../copy';
import { billRupees } from '../../../PlanBill';
import { makePlanPaymentSchema, NOTE_MAX, OFFLINE_METHODS, PLAN_PAYMENT_DEFAULTS, REFERENCE_MAX, type PlanPaymentValues } from './plan-payment.types';

interface Props {
  /** The server's bill for the plan, GST included. */
  totalPaise: number;
  onSubmit: (values: PlanPaymentValues) => Promise<void>;
  onCancel: () => void;
}

const KEY = 'venuePlans.console';

/** Money that reached Duncit outside Razorpay: how it was paid, the whole bill, and its reference. */
export function PlanPaymentForm({ totalPaise, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const schema = useMemo(() => makePlanPaymentSchema(t, totalPaise, billRupees), [t, totalPaise]);
  const { control, handleSubmit, formState } = useForm<PlanPaymentValues>({ resolver: zodResolver(schema), defaultValues: PLAN_PAYMENT_DEFAULTS });
  const methods = OFFLINE_METHODS.map((value) => ({ value, label: t(`venuePlans.payments.methods.${value}`) }));
  return (
    <Stack component="form" spacing={2} noValidate onSubmit={handleSubmit(onSubmit)} data-testid="plan-payment-form">
      <RhfSelect control={control} name="method" label={t(`${KEY}.methodLabel`)} options={methods} />
      <RhfTextField
        control={control}
        name="amount"
        label={t(`${KEY}.amountLabel`)}
        hint={t(`${KEY}.amountHint`, { vars: { amount: billRupees(totalPaise) } })}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
      />
      <RhfTextField control={control} name="reference" label={t(`${KEY}.referenceLabel`)} hint={t(`${KEY}.referenceHint`)} slotProps={{ htmlInput: { maxLength: REFERENCE_MAX } }} />
      <RhfTextField control={control} name="note" label={t(`${KEY}.noteLabel`)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: NOTE_MAX } }} />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={formState.isSubmitting}>
          {t('venuePlans.actions.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" disabled={formState.isSubmitting} data-testid="plan-payment-submit">
          {t(`${KEY}.save`)}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
