import { useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useSettledQuery } from '../../wizard/useSettledQuery';
import { WHATSAPP_ESTIMATE, WHATSAPP_RATES, WHATSAPP_WALLET, type WhatsappEstimate, type WhatsappRates } from '../queries';

/** Long enough that looking through AiSensy's campaigns asks about the one that was settled on. */
const SETTLE_MS = 400;

/** What sending an AiSensy campaign to this many people comes to, against the wallet: asked again whenever either changes. */
export function useWhatsappCost(campaignName: string, messages: number) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [refreshing, setRefreshing] = useState(false);
  const rates = useQuery<{ whatsappRates: WhatsappRates }>(WHATSAPP_RATES).data?.whatsappRates;
  const { data, error, loading, idle, refetch } = useSettledQuery<{ whatsappEstimate: WhatsappEstimate }>(
    WHATSAPP_ESTIMATE,
    campaignName && messages > 0 ? { wa_campaign_name: campaignName, messages } : null,
    SETTLE_MS,
  );

  const refresh = async () => {
    setRefreshing(true);
    try {
      // Read from AiSensy now: what is asked for next is set against that.
      await client.query({ query: WHATSAPP_WALLET, variables: { fresh: true }, fetchPolicy: 'no-cache' });
      await refetch();
    } catch (failure) {
      notifyError(parseApiError(failure, t('marketing.campaigns.whatsapp.wallet.failed')));
    } finally {
      setRefreshing(false);
    }
  };

  return { estimate: data?.whatsappEstimate ?? null, error, loading, idle, rates, refresh, refreshing };
}

export type WhatsappCost = ReturnType<typeof useWhatsappCost>;

/** An estimate that says something: AiSensy named what the message is billed as. */
export const isPriced = (estimate: WhatsappEstimate | null): estimate is WhatsappEstimate => Boolean(estimate?.category);
