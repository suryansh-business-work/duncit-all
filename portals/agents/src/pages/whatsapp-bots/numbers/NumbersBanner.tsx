import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';

interface Props {
  provider: WhatsappBotProvider;
  /** OpenWA: whether the gateway's events reach the server. */
  eventsEnabled: boolean;
  /** AiSensy: whether the incoming-message webhook secret is set. */
  webhookSecretSet: boolean;
}

/**
 * Why a provider's bots may hear nothing: OpenWA with its gateway events off, AiSensy without the webhook
 * secret (every incoming message is refused). AiSensy also says the secret goes on each webhook by hand.
 */
export default function NumbersBanner({ provider, eventsEnabled, webhookSecretSet }: Readonly<Props>) {
  const { t } = useTranslation();
  if (provider === 'OPENWA') {
    return eventsEnabled ? null : (
      <Alert severity="warning" data-testid="agents-numbers-events-off">
        {t('agents.whatsappBots.numbers.eventsOff')}
      </Alert>
    );
  }
  return (
    <Stack spacing={1}>
      {webhookSecretSet ? null : (
        <Alert severity="warning" data-testid="agents-numbers-secret-missing">
          {t('agents.whatsappBots.numbers.secretMissing')}
        </Alert>
      )}
      <Alert severity="info">{t('agents.whatsappBots.numbers.webhookHint')}</Alert>
    </Stack>
  );
}
