import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { AUTOMATION_FLOW, AUTOMATION_OPTIONS } from '../queries';
import type { AutomationChannel, AutomationFlow, AutomationOptions, WhatsappBotProvider } from '../types';
import BuilderFrame from './BuilderFrame';

export interface AutomationBuilderProps {
  channel: AutomationChannel;
  /** WhatsApp bots: the provider they answer through. Left out, the flow's own provider is used. */
  provider?: WhatsappBotProvider;
  flowId: string;
  /** Where the flows list lives — Back goes there unless `onBack` says otherwise. */
  basePath: string;
  onBack?: () => void;
}

/**
 * One flow's builder. The host owns the route: it passes the channel, the
 * provider and the flow id it read from its own URL.
 *
 * The step palette is the server's list for this channel and provider
 * (automationOptions.node_kinds), and the options are asked for the bot's first
 * number, so an AiSensy bot sees that account's campaigns and templates.
 */
export default function AutomationBuilder({ channel, provider, flowId, basePath, onBack }: Readonly<AutomationBuilderProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const flowQuery = useQuery<{ automationFlow: AutomationFlow | null }>(AUTOMATION_FLOW, { variables: { id: flowId }, fetchPolicy: 'network-only' });
  const flow = flowQuery.data?.automationFlow ?? null;
  const botProvider = channel === 'WHATSAPP' ? (provider ?? flow?.provider ?? null) : null;
  const optionsQuery = useQuery<{ automationOptions: AutomationOptions }>(AUTOMATION_OPTIONS, {
    variables: { channel, provider: botProvider, account_key: botProvider ? (flow?.numbers[0] ?? null) : null },
    skip: !flow,
    fetchPolicy: 'cache-and-network',
  });
  // A bot-settings save can change the first number and so the variables: keep the
  // options already on screen while the new ones load, rather than unmount the canvas.
  const options = optionsQuery.data?.automationOptions ?? optionsQuery.previousData?.automationOptions ?? null;
  const back = onBack ?? (() => navigate(basePath));

  return (
    <QueryGuard loading={(flowQuery.loading && !flow) || (optionsQuery.loading && !options)} error={flowQuery.error ?? optionsQuery.error}>
      {flow && options ? (
        <BuilderFrame key={flow.id} flow={flow} options={options} channel={channel} provider={botProvider} onBack={back} />
      ) : (
        <Box sx={{ p: 2 }}>{t('ai.automation.builder.notFound')}</Box>
      )}
    </QueryGuard>
  );
}
