import { useMemo, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Typography } from '@mui/material';
import { AUTOMATION_FLOWS, AutomationRunDialog, type AutomationFlowRow } from '@duncit/automation-builder';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { PauseChatForm, type PauseChatFormValues } from '../../../forms/pause-chat';
import { useNumbersOverview } from '../numbers/useNumbersOverview';
import { AGENTS_BOT_SESSIONS, type SessionRow } from '../queries';
import { sessionColumns } from './sessionColumns';
import { useChatControl, type ChatRef } from './useChatControl';

const LOG_PAGE = 'WhatsappBotSessions';
const NO_FLOWS: AutomationFlowRow[] = [];
const getRowId = (row: SessionRow) => row.id;
const NO_CHAT: ChatRef = { account_key: '', contact_phone: '' };

/**
 * A provider's sessions — one person talking with one bot on one number — newest first. A row opens the
 * transcript; its menu keeps the bots quiet in that chat for some hours, or hands it back to them.
 */
export default function SessionsTab({ provider }: Readonly<{ provider: WhatsappBotProvider }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const flows = useQuery<{ automationFlows: AutomationFlowRow[] }>(AUTOMATION_FLOWS, { variables: { channel: 'WHATSAPP', provider }, fetchPolicy: 'cache-and-network' });
  const { rows: numbers } = useNumbersOverview(provider);
  const chat = useChatControl(provider);
  const { release } = chat;
  const [runId, setRunId] = useState<string | null>(null);
  const [pausing, setPausing] = useState<SessionRow | null>(null);
  const fetchRows = useApolloTableFetch<SessionRow>(client, AGENTS_BOT_SESSIONS, 'whatsappBotSessionsTable', { extraVariables: { provider } }, [provider]);
  const flowRows = flows.data?.automationFlows ?? NO_FLOWS;

  const columns = useMemo(
    () =>
      sessionColumns(t, {
        bots: flowRows.map((flow) => ({ value: flow.id, label: flow.name })),
        numbers: numbers.map((number) => ({ value: number.key, label: number.label })),
        onOpen: (row) => setRunId(row.id),
        onPause: setPausing,
        onRelease: (row) => fireAndForget(release(row), logs.portal.agents, LOG_PAGE, 'release'),
      }),
    [t, flowRows, numbers, release],
  );

  const pausedContact = pausing ? pausing.contact_name || pausing.contact_phone : '';
  const pausedChat = pausing ?? NO_CHAT;
  const submitPause = async (values: PauseChatFormValues) => {
    if (await chat.pause(pausedChat, values)) setPausing(null);
  };

  return (
    <SectionCard title={t('agents.whatsappBots.sessions.title')}>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('agents.whatsappBots.sessions.hint')}
      </Typography>
      <DuncitTable<SessionRow>
        ariaLabel={t('agents.whatsappBots.sessions.title')}
        tableId={`agents-${provider.toLowerCase()}-sessions`}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => setRunId(row.id)}
        emptyText={t('agents.whatsappBots.sessions.empty')}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
      />
      <AutomationRunDialog runId={runId} onClose={() => setRunId(null)} />
      <PauseChatForm open={!!pausing} contact={pausedContact} submitting={chat.pausing} onClose={() => setPausing(null)} onSubmit={submitPause} />
    </SectionCard>
  );
}
