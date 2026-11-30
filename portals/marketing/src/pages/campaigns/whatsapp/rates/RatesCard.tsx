import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { ratesText } from '../cost/cost-copy';
import { UPDATE_WHATSAPP_RATES, WHATSAPP_RATES, type WhatsappRates, type WhatsappRatesInput } from '../queries';
import WhatsappRatesForm from './whatsapp-rates-form';

interface Props {
  rates: WhatsappRates;
  readOnly: boolean;
}

/** What each kind of WhatsApp message costs, and where that is from. Past campaigns keep what they cost. */
export default function RatesCard({ rates, readOnly }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [update, { loading, error }] = useMutation<{ updateWhatsappRates: WhatsappRates }>(UPDATE_WHATSAPP_RATES, {
    // The rates have no id to be stored under, so the answer is put where it is read from.
    update: (cache, result) => {
      if (result.data) cache.writeQuery({ query: WHATSAPP_RATES, data: { whatsappRates: result.data.updateWhatsappRates } });
    },
  });

  const save = async (input: WhatsappRatesInput) => {
    const result = await update({ variables: { input } }).catch(() => null);
    if (result?.data) notifySuccess(t('marketing.campaigns.whatsapp.rates.saved'));
  };

  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.rates.title')} subtitle={ratesText(t, rates, formatDateTime)}>
      <Stack spacing={2} sx={{ pt: 1 }}>
        {readOnly && <Alert severity="info">{t('marketing.campaigns.whatsapp.rates.readOnly')}</Alert>}
        <WhatsappRatesForm rates={rates} readOnly={readOnly} busy={loading} errorMessage={error ? parseApiError(error, t('marketing.campaigns.whatsapp.rates.saveFailed')) : null} onSubmit={save} />
      </Stack>
    </SectionCard>
  );
}
