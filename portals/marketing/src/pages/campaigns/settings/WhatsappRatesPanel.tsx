import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { WHATSAPP_RATES, type WhatsappRates } from '../whatsapp/queries';
import ObservedRatesCard from '../whatsapp/rates/ObservedRatesCard';
import RatesCard from '../whatsapp/rates/RatesCard';
import { mayEditRates } from '../whatsapp/rates/roles';
import { AisensyWalletCard } from '@duncit/whatsapp-groups';

export interface WhatsappRatesPanelProps {
  /** A seat that may read the settings and not change them. */
  readOnly: boolean;
}

/** Below the WhatsApp settings: the AiSensy wallet, what each kind of message costs, and what AiSensy's own bills say it does. */
export default function WhatsappRatesPanel({ readOnly }: Readonly<WhatsappRatesPanelProps>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const { data, loading, error } = useQuery<{ whatsappRates: WhatsappRates }>(WHATSAPP_RATES, { fetchPolicy: 'cache-and-network' });
  const rates = data?.whatsappRates;
  // The rates have one more seat than the settings do: whoever runs the messages answers for their price.
  const locked = readOnly && !mayEditRates(user?.roles);

  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={error && parseApiError(error, t('marketing.campaigns.whatsapp.rates.loadFailed'))}>
      {() =>
        rates && (
          <Stack spacing={2} data-testid="whatsapp-rates">
            <AisensyWalletCard symbol={rates.currency_symbol} />
            <RatesCard rates={rates} readOnly={locked} />
            <ObservedRatesCard rates={rates} readOnly={locked} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
