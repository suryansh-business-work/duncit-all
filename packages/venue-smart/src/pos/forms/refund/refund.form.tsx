import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { showPaise } from '../../shared/money';
import { REASON_MAX } from '../../shared/pin';
import { makeRefundSchema, refundDefaults, type RefundMethods, type RefundValues } from './refund.types';

interface Props {
  maxPaise: number;
  methods: RefundMethods;
  symbol: string;
  onSubmit: (values: RefundValues) => Promise<void>;
  onCancel: () => void;
}

/** Ask for money back: how much, where it goes, and why. A manager approves it after. */
export default function RefundForm({ maxPaise, methods, symbol, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeRefundSchema(t, maxPaise, methods, symbol), [t, maxPaise, methods, symbol]);
  const { control, handleSubmit, formState } = useForm<RefundValues>({ resolver: zodResolver(schema), defaultValues: refundDefaults(methods) });
  const options = methods.map((method) => ({ value: method, label: t(`venueSmartWebPos.refund.${method}`) }));
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="refund-form">
      <Typography variant="body2">{t('venueSmartWebPos.refund.max', { vars: { amount: showPaise(maxPaise, symbol) } })}</Typography>
      <RhfTextField control={control} name="amount" label={t('venueSmartWebPos.money.amountLabel')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
      <RhfSelect control={control} name="method" label={t('venueSmartWebPos.refund.method')} options={options} />
      <RhfTextField control={control} name="reason" label={t('venueSmartWebPos.common.reasonLabel')} slotProps={{ htmlInput: { maxLength: REASON_MAX } }} />
      <FormButtons submitLabel={t('venueSmartWebPos.refund.request')} busy={formState.isSubmitting} onCancel={onCancel} testId="refund" />
    </Stack>
  );
}
