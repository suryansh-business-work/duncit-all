import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { AGENTS_BOT_MCP_CALLS, type McpCallRow } from '../queries';
import { mcpColumns } from './mcpColumns';

const getRowId = (row: McpCallRow) => row.id;

/** Every MCP call to a tool that builds, runs or connects WhatsApp bots, newest first; arguments arrive redacted. */
export default function McpLogsTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<McpCallRow>(client, AGENTS_BOT_MCP_CALLS, 'whatsappBotMcpCallsTable');
  const columns = useMemo(() => mcpColumns(t), [t]);
  return (
    <SectionCard title={t('agents.whatsappBots.mcp.title')}>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('agents.whatsappBots.mcp.hint')}
      </Typography>
      <DuncitTable<McpCallRow>
        ariaLabel={t('agents.whatsappBots.mcp.title')}
        tableId="agents-whatsapp-bot-mcp"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('agents.whatsappBots.mcp.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
    </SectionCard>
  );
}
