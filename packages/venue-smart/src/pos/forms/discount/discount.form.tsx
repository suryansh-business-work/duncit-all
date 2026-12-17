import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { showPaise } from '../../shared/money';
import { REASON_MAX } from '../../shared/pin';
import { DISCOUNT_DEFAULTS, DISCOUNT_KINDS, discountPreview, makeDiscountSchema, type DiscountValues } from './discount.types';

interface Props {
  subtotalPaise: number;
  symbol: string;
  onSubmit: (values: DiscountValues) => Promise<void>;
  onCancel: () => void;
}

/** Take something off the bill: what kind, how much (with what it takes off), and why. */
export default function DiscountForm({ subtotalPaise, symbol, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeDiscountSchema(t, subtotalPaise, symbol), [t, subtotalPaise, symbol]);
  const { control, handleSubmit, formState } = useForm<DiscountValues>({ resolver: zodResolver(schema), defaultValues: DISCOUNT_DEFAULTS });
  const [kind, value] = useWatch({ control, name: ['kind', 'value'] });
  const preview = discountPreview({ kind, value }, subtotalPaise);
  const options = DISCOUNT_KINDS.map((each) => ({ value: each, label: t(`venueSmartWebPos.discount.${each}`) }));

  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="discount-form">
      <RhfSelect control={control} name="kind" label={t('venueSmartWebPos.discount.kind')} options={options} />
      {kind === 'COUPON' ? (
        <RhfTextField control={control} name="coupon_code" label={t('venueSmartWebPos.discount.coupon')} />
      ) : (
        <RhfTextField
          control={control}
          name="value"
          label={t(`venueSmartWebPos.discount.${kind}`)}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        />
      )}
      <Typography variant="body2" aria-live="polite" data-testid="discount-preview">
        {preview === null ? '' : t('venueSmartWebPos.discount.preview', { vars: { amount: showPaise(preview, symbol) } })}
      </Typography>
      <RhfTextField control={control} name="reason" label={t('venueSmartWebPos.common.reasonLabel')} slotProps={{ htmlInput: { maxLength: REASON_MAX } }} />
      <FormButtons submitLabel={t('venueSmartWebPos.discount.apply')} busy={formState.isSubmitting} onCancel={onCancel} testId="discount" />
    </Stack>
  );
}
