import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from './i18n';
import { AISENSY_SAVED_RATES } from './queries';
import AisensyObservedRatesCard from './AisensyObservedRatesCard';
import AisensyWalletCard from './AisensyWalletCard';

/**
 * The AiSensy wallet and its number's tier, then what AiSensy really billed per
 * message beside the saved rates. Reads only: the rates are changed in
 * Marketing › Campaign Settings.
 */
export default function AisensyWalletPanel() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(AISENSY_SAVED_RATES, { fetchPolicy: 'cache-and-network' });
  const rates = data?.whatsappRates;

  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={error && parseApiError(error, t('marketing.campaigns.whatsapp.rates.loadFailed'))}>
      {() =>
        rates && (
          <Stack spacing={2} data-testid="aisensy-wallet-panel">
            <AisensyWalletCard symbol={rates.currency_symbol} />
            <AisensyObservedRatesCard rates={rates} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
