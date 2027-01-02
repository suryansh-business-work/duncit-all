import { useWatch } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { TAX_PAYOUT_KIND_OPTIONS, tcsAdvice } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import TaxRule from '../../../../components/TaxRule';
import type { TaxSectionProps } from './tax-deductions.types';

/** GST tax collected at source from registered suppliers. */
export default function TcsFields({ control }: Readonly<TaxSectionProps>) {
  const { t } = useTranslation();
  const rate = useWatch({ control, name: 'tcs_rate_pct' });
  const text = (key: string) => t(`finance.taxDeductions.tcs.${key}`);
  const kinds = TAX_PAYOUT_KIND_OPTIONS.map((value) => ({ value, label: t(`finance.taxDeductions.kinds.${value}`) }));
  return (
    <Stack spacing={2}>
      <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
        {text('title')}
      </Typography>
      <RhfSwitch control={control} name="tcs_enabled" label={text('enabled')} hint={text('enabledHint')} />
      <RhfTextField
        control={control}
        name="tcs_rate_pct"
        label={text('rate')}
        hint={text('rateHint')}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
      />
      <RhfSelect control={control} name="tcs_payout_kinds" multiple options={kinds} label={text('kinds')} hint={text('kindsHint')} />
      <TaxRule rule="finance.taxDeductions.tcs.rule" warnings={tcsAdvice(rate)} />
    </Stack>
  );
}
