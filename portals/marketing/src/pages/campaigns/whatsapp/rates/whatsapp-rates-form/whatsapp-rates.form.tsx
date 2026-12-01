import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../../rates';
import { useMoney } from '../../cost/useMoney';
import type { WhatsappRates, WhatsappRatesInput } from '../../queries';
import { rateCopy, withFee } from '../rates-copy';
import { RATE_LIMITS, RATE_NUMBERS, SYMBOL_MAX, toRatesInput, toRatesValues, whatsappRatesSchema, type WhatsappRatesValues } from './whatsapp-rates.types';

const HALF = { xs: 12, md: 6 } as const;
/** A price per message is felt by the thousand: a decimal point in the wrong place shows there. */
const THOUSAND = 1_000;

interface Props {
  rates: WhatsappRates;
  /** Everybody who runs WhatsApp campaigns may read the rates; a manager changes them. */
  readOnly: boolean;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (input: WhatsappRatesInput) => void;
}

/** What each kind of WhatsApp message costs, typed by hand. */
export default function WhatsappRatesForm({ rates, readOnly, busy, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const resolver = useMemo(() => zodResolver(whatsappRatesSchema(t)), [t]);
  const { control, handleSubmit, formState, reset } = useForm<WhatsappRatesValues>({ defaultValues: toRatesValues(rates), resolver, mode: 'onChange' });
  // Read now: react-hook-form only follows a flag that was read while rendering.
  const { isDirty } = formState;
  const [marketing, fee, tax, symbol] = useWatch({ control, name: ['marketing_per_msg', 'platform_fee_per_msg', 'tax_percent', 'currency_symbol'] });
  const money = useMoney(symbol);
  const example = withFee(Number(marketing), Number(fee)) * THOUSAND * (1 + Number(tax) / 100);

  // What the server last answered is the baseline, not a pending edit.
  useEffect(() => reset(toRatesValues(rates)), [rates, reset]);

  return (
    <form noValidate aria-label={t('marketing.campaigns.whatsapp.rates.title')} onSubmit={handleSubmit((values) => onSubmit(toRatesInput(values, rates)))}>
      <Grid container spacing={2}>
        {RATE_NUMBERS.map((name) => {
          const [min, max] = RATE_LIMITS[name];
          const { label, hint } = rateCopy(t, name);
          return (
            <Grid key={name} size={HALF}>
              <RhfTextField control={control} name={name} type="number" required disabled={readOnly || busy} label={label} hint={hint} slotProps={{ htmlInput: { min, max, step: 'any' } }} />
            </Grid>
          );
        })}
        <Grid size={HALF}>
          <RhfTextField
            control={control}
            name="currency_symbol"
            required
            disabled={readOnly || busy}
            label={t('marketing.common.currencySymbol')}
            hint={t('marketing.campaigns.whatsapp.rates.symbolHint')}
            slotProps={{ htmlInput: { maxLength: SYMBOL_MAX } }}
          />
        </Grid>
        {Number.isFinite(example) && (
          <Grid size={12}>
            <Typography variant="body2" data-testid="rates-example">
              {t('marketing.campaigns.whatsapp.rates.example', { vars: { n: numbers.count(THOUSAND), amount: money.amount(example) } })}
            </Typography>
          </Grid>
        )}
        {!readOnly && <FormActionsRow busy={busy} disabled={!isDirty} errorMessage={errorMessage} submitLabel={t('marketing.campaigns.whatsapp.rates.save')} />}
      </Grid>
    </form>
  );
}
