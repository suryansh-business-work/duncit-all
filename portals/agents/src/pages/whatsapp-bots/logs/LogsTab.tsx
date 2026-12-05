import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useNumbersOverview } from '../numbers/useNumbersOverview';
import { AGENTS_BOT_EVENTS, type EventRow } from '../queries';
import { eventColumns } from './eventColumns';

const getRowId = (row: EventRow) => row.id;

/** A provider's bot log, newest first: every message routed or ignored (and why), every reply sent or refused, every takeover. */
export default function LogsTab({ provider }: Readonly<{ provider: WhatsappBotProvider }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { rows: numbers } = useNumbersOverview(provider);
  const fetchRows = useApolloTableFetch<EventRow>(client, AGENTS_BOT_EVENTS, 'whatsappBotEventsTable', { extraVariables: { provider } }, [provider]);
  const columns = useMemo(() => eventColumns(t, numbers.map((number) => ({ value: number.key, label: number.label }))), [t, numbers]);
  return (
    <SectionCard title={t('agents.whatsappBots.logs.title')}>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('agents.whatsappBots.logs.hint')}
      </Typography>
      <DuncitTable<EventRow>
        ariaLabel={t('agents.whatsappBots.logs.title')}
        tableId={`agents-${provider.toLowerCase()}-bot-logs`}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('agents.whatsappBots.logs.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
    </SectionCard>
  );
}
