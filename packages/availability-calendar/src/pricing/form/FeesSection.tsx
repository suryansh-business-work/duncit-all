import { Controller, type Control } from 'react-hook-form';
import { FormControlLabel, Grid, Stack, Switch } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { HelpTip, SectionCard } from '@duncit/ui';
import { NumberField } from './fields';
import type { VenuePricingFormValues } from './venue-pricing.types';

interface Props {
  control: Control<VenuePricingFormValues>;
}

/**
 * The fees on top of the price, the refundable deposit and GST. The minimum
 * spend lives with the booking offers (`venueSettings.offers.min_spend`).
 */
export default function FeesSection({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const about = (label: string) => t('studioMenu.infoButton', { vars: { label } });
  const deposit = t('venuePricing.fees.deposit');
  const gst = t('venuePricing.fees.gst');
  return (
    <SectionCard title={t('venuePricing.fees.title')} subtitle={t('venuePricing.fees.subtitle')}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <NumberField
            control={control}
            name="deposit"
            label={deposit}
            hint={t('venuePricing.fees.depositHint')}
            info={{ text: t('venuePricing.fees.depositInfo'), label: about(deposit) }}
            rupee
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <NumberField control={control} name="cleaning_fee" label={t('venuePricing.fees.cleaning')} rupee />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <NumberField
            control={control}
            name="pet_fee"
            label={t('venuePricing.fees.pet')}
            hint={t('venuePricing.fees.petHint')}
            rupee
          />
        </Grid>
        <Grid size={12}>
          <Controller
            control={control}
            name="gst_enabled"
            render={({ field }) => (
              <Stack direction="row" sx={{ alignItems: 'center' }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                    data-testid="pricing-gst"
                  />
                }
                label={gst}
              />
              <HelpTip title={t('venuePricing.fees.gstInfo')} label={about(gst)} />
              </Stack>
            )}
          />
        </Grid>
      </Grid>
    </SectionCard>
  );
}
