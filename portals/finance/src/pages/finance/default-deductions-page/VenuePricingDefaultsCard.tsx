import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Card, CardContent, FormControlLabel, FormHelperText, Stack, Switch, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { pricingInclusionSchema } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_INTRO_KEY,
  PRICING_INCLUSION_SWITCHES,
  parseApiError,
  pricingInclusionFormValues,
  pricingInclusionHintKey,
  pricingInclusionInput,
  type PricingInclusionFormValues,
  type PricingInclusionSwitch,
} from '@duncit/utils';
import { UPDATE_DEDUCTIONS } from './queries';

/** The two Finance settings this card edits, as `financeSettings` reads them. */
export interface VenuePricingDefaultsSource {
  venue_gst_inclusive?: boolean | null;
  venue_commission_inclusive?: boolean | null;
}

/** One switch: its position, the info button that says why it exists, and the hint for that position. */
function DefaultSwitch({ sw, control }: Readonly<{ sw: PricingInclusionSwitch; control: Control<PricingInclusionFormValues> }>) {
  const { t } = useTranslation();
  const hintId = `finance-pricing-${sw.key}-hint`;
  return (
    <Controller
      control={control}
      name={`${sw.key}.included`}
      render={({ field }) => (
        <Stack data-testid={`finance-pricing-${sw.key}`}>
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            <FormControlLabel
              sx={{ mr: 0.5 }}
              control={
                <Switch
                  checked={field.value}
                  onChange={(_, value) => field.onChange(value)}
                  onBlur={field.onBlur}
                  slotProps={{ input: { ref: field.ref, 'aria-describedby': hintId } }}
                />
              }
              label={t(sw.labelKey)}
            />
            <HelpTip title={t(sw.infoKey)} label={t(PRICING_INCLUSION_COPY.infoLabel)} />
          </Stack>
          <FormHelperText id={hintId} sx={{ mt: 0, ml: 0 }}>
            {t(pricingInclusionHintKey(sw, field.value))}
          </FormHelperText>
        </Stack>
      )}
    />
  );
}

/** The switches as a form of their own, saved apart from the deduction sliders. */
function DefaultsForm({ values }: Readonly<{ values: PricingInclusionFormValues }>) {
  const { t } = useTranslation();
  const [update, { loading: saving }] = useMutation(UPDATE_DEDUCTIONS);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PricingInclusionFormValues>({ resolver: zodResolver(pricingInclusionSchema), defaultValues: values });
  const { reset } = form;

  useEffect(() => reset(values), [values, reset]);

  const submit = form.handleSubmit(async (next) => {
    setError(null);
    try {
      await update({ variables: { input: pricingInclusionInput(next, 'DEFAULT') } });
      // Saved as shown: the sliders' unsaved edits are never reset by a re-read.
      reset(next);
      notifySuccess(t(PRICING_INCLUSION_COPY.saved));
    } catch (saveError) {
      setError(parseApiError(saveError, t(PRICING_INCLUSION_COPY.saveFailed)));
      logs.portal.finance.warn('VenuePricingDefaultsCard', 'save', { error: saveError });
    }
  });

  return (
    <form noValidate aria-label={t(PRICING_INCLUSION_COPY.title)} onSubmit={submit}>
      <Stack spacing={1.5} sx={{ mt: 2 }}>
        {PRICING_INCLUSION_SWITCHES.map((sw) => (
          <DefaultSwitch key={sw.key} sw={sw} control={form.control} />
        ))}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(PRICING_INCLUSION_COPY.appliesNote)}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" loading={saving} disabled={!form.formState.isDirty}>
            {t(PRICING_INCLUSION_COPY.save)}
          </DuncitButton>
        </Box>
      </Stack>
    </form>
  );
}

/**
 * Finance › Default Deductions › Venue offer pricing: whether a price a host
 * offers a venue already includes the venue's GST and Duncit's venue
 * commission, or has them added on top — the default for every offer whose
 * host and venue set neither switch. Saved through updateFinanceSettings; the
 * server freezes the answer on each quote, so a change prices new offers only.
 * The copy and the form ↔ input mapping are @duncit/utils venue-pricing-inclusion,
 * the rules @duncit/forms `pricingInclusionSchema` — the same every other
 * surface uses.
 */
export default function VenuePricingDefaultsCard({ settings }: Readonly<{ settings: VenuePricingDefaultsSource | null | undefined }>) {
  const { t } = useTranslation();
  const gst = settings?.venue_gst_inclusive;
  const commission = settings?.venue_commission_inclusive;
  const values = useMemo(
    () =>
      typeof gst === 'boolean' && typeof commission === 'boolean'
        ? pricingInclusionFormValues(null, { gst_inclusive: gst, commission_inclusive: commission }, 'DEFAULT')
        : null,
    [gst, commission],
  );

  return (
    <Card variant="outlined" data-testid="venue-pricing-defaults">
      <CardContent>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t(PRICING_INCLUSION_COPY.title)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(PRICING_INCLUSION_INTRO_KEY.DEFAULT)}
        </Typography>
        {values ? (
          <DefaultsForm values={values} />
        ) : (
          <Alert severity="error" sx={{ mt: 2 }}>
            {t(PRICING_INCLUSION_COPY.loadFailed)}
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
