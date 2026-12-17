import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { showPaise } from '../../shared/money';
import { CARD_REFERENCE_MAX, changePreview, makePaySchema, payDefaults, type PayMethod, type PayValues } from './pay.types';

interface Props {
  method: PayMethod;
  duePaise: number;
  symbol: string;
  onSubmit: (values: PayValues) => Promise<void>;
  onCancel: () => void;
}

const MONEY_INPUT = { htmlInput: { inputMode: 'decimal' as const } };

const SUBMIT_KEY: Readonly<Record<PayMethod, string>> = {
  CASH: 'venueSmartWebPos.pay.recordCash',
  CARD: 'venueSmartWebPos.pay.recordCard',
  UPI: 'venueSmartWebPos.pay.upiStart',
};

/** One payment: the amount, and what the method needs — cash handed over (with the change), or the card slip's reference. */
export default function PayForm({ method, duePaise, symbol, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makePaySchema(t, method, duePaise, symbol), [t, method, duePaise, symbol]);
  const { control, handleSubmit, formState } = useForm<PayValues>({ resolver: zodResolver(schema), defaultValues: payDefaults(duePaise) });
  const [amount, tendered] = useWatch({ control, name: ['amount', 'tendered'] });
  const change = method === 'CASH' ? changePreview(amount, tendered) : null;

  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid={`pay-${method.toLowerCase()}-form`}>
      <RhfTextField control={control} name="amount" label={t('venueSmartWebPos.pay.amount')} hint={t('venueSmartWebPos.pay.amountHint')} slotProps={MONEY_INPUT} />
      {method === 'CASH' ? (
        <>
          <RhfTextField control={control} name="tendered" label={t('venueSmartWebPos.pay.tendered')} slotProps={MONEY_INPUT} />
          <Typography variant="h6" component="p" aria-live="polite" data-testid="pay-change">
            {change === null ? '' : t('venueSmartWebPos.pay.change', { vars: { amount: showPaise(change, symbol) } })}
          </Typography>
        </>
      ) : null}
      {method === 'CARD' ? (
        <>
          <Alert severity="info">{t('venueSmartWebPos.pay.cardHint')}</Alert>
          <RhfTextField
            control={control}
            name="card_reference"
            label={t('venueSmartWebPos.pay.cardRef')}
            slotProps={{ htmlInput: { maxLength: CARD_REFERENCE_MAX } }}
          />
        </>
      ) : null}
      <FormButtons submitLabel={t(SUBMIT_KEY[method])} busy={formState.isSubmitting} onCancel={onCancel} testId="pay" />
    </Stack>
  );
}
