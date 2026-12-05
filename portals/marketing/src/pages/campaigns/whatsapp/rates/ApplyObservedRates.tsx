import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import PriceCheckIcon from '@mui/icons-material/PriceCheck';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { AisensyObservedBills } from '@duncit/whatsapp-groups';
import { useMoney } from '../cost/useMoney';
import { APPLY_OBSERVED_WHATSAPP_RATES, WHATSAPP_RATES, type WhatsappRates } from '../queries';
import { categoryLabel } from '../whatsapp-copy';

interface Props extends AisensyObservedBills {
  symbol: string;
}

/** Makes the bills just read the saved rates, once somebody has seen each new rate and agreed. */
export default function ApplyObservedRates({ rows, days, symbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const money = useMoney(symbol);
  const [apply, applying] = useMutation<{ applyObservedWhatsappRates: WhatsappRates }>(APPLY_OBSERVED_WHATSAPP_RATES, {
    update: (cache, result) => {
      if (result.data) cache.writeQuery({ query: WHATSAPP_RATES, data: { whatsappRates: result.data.applyObservedWhatsappRates } });
    },
  });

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
    // A failure is shown from applying.error below.
    const result = await apply({ variables: { days } }).catch(() => null);
    if (result?.data) notifySuccess(t('marketing.campaigns.whatsapp.bills.applied'));
  };

  if (rows.length === 0) return null;
  return (
    <>
      <DuncitButton variant="contained" startIcon={<PriceCheckIcon />} loading={applying.loading} onClick={applyBills}>
        {t('marketing.campaigns.whatsapp.bills.apply')}
      </DuncitButton>
      {applying.error && (
        <Alert severity="error" sx={{ flexBasis: '100%' }}>
          {parseApiError(applying.error, t('marketing.campaigns.whatsapp.rates.saveFailed'))}
        </Alert>
      )}
    </>
  );
}
