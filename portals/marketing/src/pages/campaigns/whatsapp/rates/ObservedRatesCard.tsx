import { useState } from 'react';
import { useLazyQuery, useMutation } from '@apollo/client/react';
import { Alert, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import PriceCheckIcon from '@mui/icons-material/PriceCheck';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { useMoney } from '../cost/useMoney';
import { APPLY_OBSERVED_WHATSAPP_RATES, WHATSAPP_OBSERVED_RATES, WHATSAPP_RATES, type WhatsappObservedRate, type WhatsappRates } from '../queries';
import { categoryLabel } from '../whatsapp-copy';
import { AisensyObservedRatesTable } from '@duncit/whatsapp-groups';
import { WINDOWS, windowLabel, type Days } from './rates-copy';

interface Props {
  rates: WhatsappRates;
  readOnly: boolean;
}

/** AiSensy has no price list to read: what it really took for each kind of message is the latest there is. */
export default function ObservedRatesCard({ rates, readOnly }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const money = useMoney(rates.currency_symbol);
  const [days, setDays] = useState<Days>(30);
  const [readDays, setReadDays] = useState<Days | null>(null);
  const [read, bills] = useLazyQuery<{ whatsappObservedRates: WhatsappObservedRate[] }>(WHATSAPP_OBSERVED_RATES, { fetchPolicy: 'no-cache' });
  const [apply, applying] = useMutation<{ applyObservedWhatsappRates: WhatsappRates }>(APPLY_OBSERVED_WHATSAPP_RATES, {
    update: (cache, result) => {
      if (result.data) cache.writeQuery({ query: WHATSAPP_RATES, data: { whatsappRates: result.data.applyObservedWhatsappRates } });
    },
  });
  // Bills read for another length of time are not shown under this one.
  const answered = readDays === days && !bills.loading;
  const rows = answered ? (bills.data?.whatsappObservedRates ?? []) : [];

  const readBills = () => {
    setReadDays(days);
    read({ variables: { days } }).catch(() => undefined);
  };
  const applyBills = async () => {
    const agreed = await confirm({
      title: t('marketing.campaigns.whatsapp.bills.applyTitle'),
      message: (
        <Stack spacing={1}>
          {rows.map(({ category, per_message }) => (
            <Typography key={category} variant="body2">
              {t('marketing.campaigns.whatsapp.bills.becomes', { vars: { category: categoryLabel(t, category), rate: money.price(per_message) } })}
            </Typography>
          ))}
          <Typography variant="body2">{t('marketing.campaigns.whatsapp.bills.applyText')}</Typography>
        </Stack>
      ),
      confirmLabel: t('marketing.campaigns.whatsapp.bills.apply'),
      cancelLabel: t('marketing.campaigns.confirm.goBack'),
    });
    if (!agreed) return;
    const result = await apply({ variables: { days } }).catch(() => null);
    if (result?.data) notifySuccess(t('marketing.campaigns.whatsapp.bills.applied'));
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
          {!readOnly && rows.length > 0 && (
            <DuncitButton variant="contained" startIcon={<PriceCheckIcon />} loading={applying.loading} onClick={applyBills}>
              {t('marketing.campaigns.whatsapp.bills.apply')}
            </DuncitButton>
          )}
        </Stack>
        {bills.loading && <LinearProgress aria-label={t('marketing.campaigns.whatsapp.bills.reading')} />}
        {answered && bills.error && <Alert severity="error">{parseApiError(bills.error, t('marketing.campaigns.whatsapp.bills.failed'))}</Alert>}
        {applying.error && <Alert severity="error">{parseApiError(applying.error, t('marketing.campaigns.whatsapp.rates.saveFailed'))}</Alert>}
        {answered && !bills.error && <AisensyObservedRatesTable rows={rows} rates={rates} />}
      </Stack>
    </SectionCard>
  );
}
