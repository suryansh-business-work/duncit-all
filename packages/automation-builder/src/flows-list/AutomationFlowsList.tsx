import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation, type Translate } from '../i18n';
import { AutomationFlowForm } from '../forms/automation-flow';
import { AUTOMATION_FLOWS } from '../queries';
import type { AutomationChannel, AutomationFlowRow, WhatsappBotProvider } from '../types';
import FlowsTable from './FlowsTable';
import { useFlowActions } from './useFlowActions';

const EMPTY: AutomationFlowRow[] = [];

export interface AutomationFlowsListProps {
  channel: AutomationChannel;
  /** WhatsApp bots: list (and create) the bots of one provider only. */
  provider?: WhatsappBotProvider;
  /** The list's own path; a flow opens at basePath/<flow id>. */
  basePath: string;
  /** Overrides the channel's default title. */
  title?: string;
}

function subtitleOf(channel: AutomationChannel, provider: WhatsappBotProvider | undefined, t: Translate): string {
  if (channel === 'EMAIL') return t('ai.automation.list.subtitleEmail');
  return provider === 'OPENWA' ? t('ai.automation.list.subtitleOpenwa') : t('ai.automation.list.subtitleWhatsapp');
}

/**
 * The flows on one channel (and, for WhatsApp, one provider). The host owns
 * the route; the list only needs to know where a flow opens.
 */
export default function AutomationFlowsList({ channel, provider, basePath, title }: Readonly<AutomationFlowsListProps>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ automationFlows: AutomationFlowRow[] }>(AUTOMATION_FLOWS, {
    variables: { channel, provider: provider ?? null },
    fetchPolicy: 'cache-and-network',
  });
  const rows = data?.automationFlows ?? EMPTY;
  const actions = useFlowActions({
    channel,
    provider,
    basePath,
    refetch: () => {
      refetch().catch(() => undefined);
    },
  });
  const heading = title ?? (channel === 'WHATSAPP' ? t('ai.automation.list.titleWhatsapp') : t('ai.automation.list.titleEmail'));

  return (
    <Box>
      <PageHeader
        title={heading}
        subtitle={subtitleOf(channel, provider, t)}
        actions={
          <DuncitButton
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => actions.setCreateOpen(true)}
            data-testid="automation-new-flow"
          >
            {t('ai.automation.list.newFlow')}
          </DuncitButton>
        }
        sx={{ mb: 2 }}
      />
      <QueryGuard loading={loading && !data} error={error}>
        <FlowsTable
          channel={channel}
          provider={provider}
          title={heading}
          rows={rows}
          onOpen={actions.open}
          onDuplicate={actions.copy}
          onDelete={actions.destroy}
        />
      </QueryGuard>
      <AutomationFlowForm
        open={actions.createOpen}
        submitting={actions.creating}
        onClose={() => actions.setCreateOpen(false)}
        onSubmit={actions.create}
      />
    </Box>
  );
}
