import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { Translate } from '../labels';
import { CRM_VOIP_AGENTS, type VoipAgentRow } from '../queries';

const PLATFORMS = ['WEB', 'ANDROID', 'IOS'] as const;

const platformLabel = (t: Translate, platform: string) =>
  (PLATFORMS as readonly string[]).includes(platform) ? t(`tech.environment.vobiz.agents.platform${platform}`) : platform;

function columnsFor(t: Translate): DuncitColumn<VoipAgentRow>[] {
  return [
    { field: 'name', headerName: t('tech.environment.vobiz.agents.col.agent'), type: 'text', flex: 1, minWidth: 180, valueGetter: (r) => r.name || r.email },
    { field: 'identity', headerName: t('tech.environment.vobiz.agents.col.identity'), type: 'text', flex: 1, minWidth: 220, valueGetter: (r) => r.identity },
    {
      field: 'platform',
      headerName: t('tech.environment.vobiz.agents.col.platform'),
      type: 'enum',
      width: 140,
      options: PLATFORMS.map((p) => ({ value: p, label: platformLabel(t, p) })),
      valueGetter: (r) => platformLabel(t, r.platform),
    },
    {
      field: 'registered',
      headerName: t('tech.environment.vobiz.agents.col.status'),
      type: 'text',
      width: 150,
      valueGetter: (r) => (r.registered ? t('tech.environment.vobiz.agents.registered') : t('tech.environment.vobiz.agents.notRegistered')),
      cellRenderer: (r) => (
        <Chip
          size="small"
          color={r.registered ? 'success' : 'default'}
          label={r.registered ? t('tech.environment.vobiz.agents.registered') : t('tech.environment.vobiz.agents.notRegistered')}
        />
      ),
    },
    { field: 'error', headerName: t('tech.environment.vobiz.agents.col.error'), type: 'text', flex: 1, minWidth: 180, valueGetter: (r) => r.error || EM_DASH },
    {
      field: 'last_seen_at',
      headerName: t('tech.environment.vobiz.agents.col.lastSeen'),
      type: 'date',
      width: 190,
      valueGetter: (r) => formatDateTime(r.last_seen_at),
    },
  ];
}

/** Environment › Vobiz › Agents: each agent's CRM web or app endpoint and whether it is signed in to calling. */
export default function AgentsPanel() {
  const { t } = useTranslation();
  const agents = useQuery(CRM_VOIP_AGENTS, { fetchPolicy: 'cache-and-network' });
  const rows = agents.data?.crmVoipAgents;
  const columns = useMemo(() => columnsFor(t), [t]);
  const fetchRows = useMemo(
    () => clientTableFetch(rows ?? [], (r) => `${r.name} ${r.email} ${r.identity} ${r.platform}`, columns),
    [rows, columns]
  );

  return (
    <Stack spacing={1.5} data-testid="vobiz-agents-panel">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('tech.environment.vobiz.agents.subtitle')}
      </Typography>
      <QueryGuard loading={agents.loading && !rows} error={rows ? undefined : agents.error} errorText={parseApiError(agents.error)}>
        {rows ? (
          <DuncitTable<VoipAgentRow>
            ariaLabel={t('tech.environment.vobiz.agents.title')}
            tableId="tech-vobiz-agents"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={(r) => `${r.user_id}:${r.platform}`}
            emptyText={t('tech.environment.vobiz.agents.empty')}
          />
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
