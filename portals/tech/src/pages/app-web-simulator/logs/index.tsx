import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Box, Chip, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorLogCategory } from '@duncit/gql-types';
import { useSimulatorAccess } from '../shared/access';
import { labelOf } from '../shared/labels';
import LogsTable from './LogsTable';
import VerifyLogs from './VerifyLogs';
import { LOG_KEY, categoriesFor } from './labels';

const SESSION_PARAM = 'session';

/** Session & Activity Logs: one tab a log. `?session=<id>` shows one session's lines only. */
export default function LogsPage() {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const security = can('simulator.logs.security');
  const [params, setParams] = useSearchParams();
  const sessionId = params.get(SESSION_PARAM) ?? '';
  const items = useMemo(() => categoriesFor(security).map((value) => ({ value, label: labelOf(LOG_KEY, value, t) })), [security, t]);
  const tabs = useTabParam<SimulatorLogCategory>({ items, fallback: 'SESSION' });

  const clearSession = () => {
    const next = new URLSearchParams(params);
    next.delete(SESSION_PARAM);
    setParams(next, { replace: true });
  };

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.logs')} subtitle={t('simulatorAdmin.logs.subtitle')} />
      {security && <VerifyLogs />}
      {sessionId && (
        <Box>
          <Chip label={t('simulatorAdmin.logs.oneSession', { vars: { id: sessionId } })} onDelete={clearSession} />
        </Box>
      )}
      <DuncitTabs {...tabs} idPrefix="simulator-logs" variant="scrollable" />
      <Box {...tabPanelProps('simulator-logs', tabs.value)}>
        <LogsTable key={tabs.value} category={tabs.value} sessionId={sessionId} />
      </Box>
    </Stack>
  );
}
