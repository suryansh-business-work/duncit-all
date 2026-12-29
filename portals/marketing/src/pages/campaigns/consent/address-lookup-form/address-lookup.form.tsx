import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { channelText } from '../copy';
import { CONSENT_CHANNELS, type AskedAddress } from '../queries';
import { addressLookupSchema, toAskedAddress, type AddressLookupValues } from './address-lookup.types';

interface Props {
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (asked: AskedAddress) => void;
}

/** Which email address or WhatsApp number to look up. */
export default function AddressLookupForm({ busy, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(addressLookupSchema(t)), [t]);
  const { control, handleSubmit } = useForm<AddressLookupValues>({ defaultValues: { channel: 'EMAIL', address: '' }, resolver });
  const channel = useWatch({ control, name: 'channel' });
  const options = CONSENT_CHANNELS.map((value) => ({ value, label: channelText(t, value) }));
  const addressLabel = channel === 'EMAIL' ? t('marketing.campaigns.consent.emailAddress') : t('marketing.campaigns.consent.whatsappNumber');

  return (
    <form noValidate aria-label={t('marketing.campaigns.consent.title')} onSubmit={handleSubmit((values) => onSubmit(toAskedAddress(values)))}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfSelect control={control} name="channel" options={options} label={t('marketing.campaigns.consent.channel')} fullWidth />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <RhfTextField control={control} name="address" label={addressLabel} fullWidth />
        </Grid>
        <FormActionsRow busy={busy} errorMessage={errorMessage} submitLabel={t('marketing.campaigns.consent.lookUp')} />
      </Grid>
    </form>
  );
}
