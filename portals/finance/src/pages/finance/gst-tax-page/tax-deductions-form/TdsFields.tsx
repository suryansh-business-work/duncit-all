import { useWatch } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { TAX_PAYOUT_KIND_OPTIONS, tdsAdvice } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import TaxRule from '../../../../components/TaxRule';
import type { TaxSectionProps } from './tax-deductions.types';

const decimal = { htmlInput: { inputMode: 'decimal' } } as const;

/** Income-tax TDS on e-commerce participants. */
export default function TdsFields({ control }: Readonly<TaxSectionProps>) {
  const { t } = useTranslation();
  const [rate, noPanRate, threshold] = useWatch({
    control,
    name: ['tds_rate_pct', 'tds_no_pan_rate_pct', 'tds_threshold'],
  });
  const text = (key: string) => t(`finance.taxDeductions.tds.${key}`);
  const kinds = TAX_PAYOUT_KIND_OPTIONS.map((value) => ({ value, label: t(`finance.taxDeductions.kinds.${value}`) }));
  return (
    <Stack spacing={2}>
      <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
        {text('title')}
      </Typography>
      <RhfSwitch control={control} name="tds_enabled" label={text('enabled')} hint={text('enabledHint')} />
      <RhfTextField control={control} name="tds_rate_pct" label={text('rate')} hint={text('rateHint')} slotProps={decimal} />
      <RhfTextField control={control} name="tds_no_pan_rate_pct" label={text('noPanRate')} hint={text('noPanRateHint')} slotProps={decimal} />
      <RhfTextField control={control} name="tds_threshold" label={text('threshold')} hint={text('thresholdHint')} slotProps={decimal} />
      <RhfSwitch control={control} name="tds_catch_up" label={text('catchUp')} hint={text('catchUpHint')} />
      <RhfSelect control={control} name="tds_payout_kinds" multiple options={kinds} label={text('kinds')} hint={text('kindsHint')} />
      <TaxRule rule="finance.taxDeductions.tds.rule" warnings={tdsAdvice(rate, noPanRate, threshold)} />
    </Stack>
  );
}
