import { useState } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { WINDOWS, windowLabel, type Days } from './copy';
import { useTranslation } from './i18n';
import { AISENSY_OBSERVED_RATES, type SavedRates } from './queries';
import ObservedRatesTable from './ObservedRatesTable';

export interface AisensyObservedRatesCardProps {
  rates: SavedRates;
}

/** AiSensy has no price list to read: what it really took for each kind of message lately is the latest rate there is. Read only. */
export default function AisensyObservedRatesCard({ rates }: Readonly<AisensyObservedRatesCardProps>) {
  const { t } = useTranslation();
  const [days, setDays] = useState<Days>(30);
  const [readDays, setReadDays] = useState<Days | null>(null);
  const [read, bills] = useLazyQuery(AISENSY_OBSERVED_RATES, { fetchPolicy: 'no-cache' });
  // Bills read for another length of time are not shown under this one.
  const answered = readDays === days && !bills.loading;

  const readBills = () => {
    setReadDays(days);
    // A failure is shown from bills.error below.
    read({ variables: { days } }).catch(() => undefined);
  };

  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.bills.title')} subtitle={t('marketing.campaigns.whatsapp.bills.text')}>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField select size="small" label={t('marketing.whatsappCampaigns.window')} value={days} onChange={(event) => setDays(Number(event.target.value) as Days)} sx={{ minWidth: 180 }}>
            {WINDOWS.map((one) => (
              <MenuItem key={one} value={one}>
                {windowLabel(t, one)}
              </MenuItem>
            ))}
          </TextField>
          <DuncitButton variant="outlined" startIcon={<ReceiptLongIcon />} loading={bills.loading} onClick={readBills}>
            {t('marketing.campaigns.whatsapp.bills.read')}
          </DuncitButton>
        </Stack>
        {bills.loading && <LinearProgress aria-label={t('marketing.campaigns.whatsapp.bills.reading')} />}
        {answered && bills.error && <Alert severity="error">{parseApiError(bills.error, t('marketing.campaigns.whatsapp.bills.failed'))}</Alert>}
        {answered && !bills.error && <ObservedRatesTable rows={bills.data?.whatsappObservedRates ?? []} rates={rates} />}
      </Stack>
    </SectionCard>
  );
}
