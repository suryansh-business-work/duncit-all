import { useState } from 'react';
import { Alert, Box, Button, Chip, Collapse, FormControlLabel, FormHelperText, Paper, Stack, Switch, Typography } from '@mui/material';
import type { IntelConnector, IntelSyncProgress, IntelTestResult } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { ConfirmDialog } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { ENV_LABEL_KEYS } from '../../../components/sources';
import ConnectorStatusChip from '../../../components/sync/ConnectorStatusChip';
import ScheduleLine from '../../../components/sync/ScheduleLine';
import SyncProgressBar from '../../../components/sync/SyncProgressBar';
import { intelLog } from '../../../lib/logger';
import { relativeTime } from '../../../lib/time';
import DatabaseInfo from './database/DatabaseInfo';
import ToolsTable from './ToolsTable';
import type { useConnectorActions } from './useConnectorActions';

interface Props {
  connector: IntelConnector;
  /** Production's or staging's database, or Duncit MCP: connected by the server, so it is switched off rather than deleted. */
  builtin: boolean;
  actions: ReturnType<typeof useConnectorActions>;
  testResult: IntelTestResult | null;
  /** Its sync that is waiting or running now, if there is one. */
  run?: IntelSyncProgress | null;
  onEdit: () => void;
}

/** This server's own MCP (no tool list to discover) and Gmail mailboxes connected with Google (removed by disconnecting the account). */
const DUNCIT_MCP_ENTRY = 'duncit';
const GMAIL_OAUTH_ENTRY = 'oauth';

const bg = (p: Promise<unknown>, what: string) => fireAndForget(p, intelLog, '/setting', `ConnectorCard.${what}`);

/** What is still missing, in the console's words; a kind without its own words shows the server's. */
const SETUP_KEYS: Record<string, string> = { MONGODB: 'intel.settings.connectors.builtinNoCollections', SLACK: 'intel.settings.connectors.noChannels' };

/** One connector: state, credentials entry, how far its sync is, last and next sync, and Test / Sync / Edit / Enable / Delete (+ sizes for a database, tools for MCP). */
export default function ConnectorCard({ connector: c, builtin, actions, testResult, run = null, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const duncitMcp = c.kind === 'MCP' && c.env_entry_id === DUNCIT_MCP_ENTRY;
  const remoteMcp = c.kind === 'MCP' && !duncitMcp;
  const oauthGmail = c.kind === 'GMAIL' && c.env_entry_id === GMAIL_OAUTH_ENTRY;
  const setupKey = SETUP_KEYS[c.kind];
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1, minWidth: 160 }}>{c.name}</Typography>
        <Chip size="small" label={t(ENV_LABEL_KEYS[c.environment] ?? 'intel.env.STAGING')} color={c.environment === 'PRODUCTION' ? 'error' : 'default'} variant="outlined" />
        <ConnectorStatusChip connector={c} syncing={Boolean(run)} />
        <FormControlLabel control={<Switch checked={c.enabled} onChange={() => bg(actions.toggle(c), 'toggle')} slotProps={{ input: { 'aria-describedby': `connector-${c.id}-enabled-hint` } }} />} label={c.enabled ? t('intel.settings.connectors.on') : t('intel.settings.connectors.off')} />
      </Stack>
      <FormHelperText id={`connector-${c.id}-enabled-hint`} sx={{ mx: 0 }}>{t('intel.settings.connectors.enabledHint')}</FormHelperText>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {t('intel.settings.connectors.entryLine', { vars: { entry: c.env_entry_name || t('intel.settings.connectors.entryMissing') } })}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p">
        {t('intel.settings.connectors.freshness', { vars: { when: relativeTime(c.last_sync_at, t), count: c.kind === 'MCP' ? c.tools.length : c.indexed_count } })}
      </Typography>
      <ScheduleLine connector={c} />
      {run && <SyncProgressBar run={run} name={c.name} />}
      {duncitMcp && <Alert severity="info" sx={{ mt: 1 }}>{t('intel.settings.connectors.duncitNote')}</Alert>}
      {c.setup_needed && <Alert severity="warning" sx={{ mt: 1 }}>{setupKey ? t(setupKey) : c.setup_needed}</Alert>}
      {c.kind === 'MONGODB' && <DatabaseInfo key={c.config} connector={c} />}
      {c.last_error && <Alert severity="error" sx={{ mt: 1 }}>{c.last_error}</Alert>}
      {testResult && (
        <Alert severity={testResult.ok ? 'success' : 'error'} sx={{ mt: 1 }}>
          {testResult.message}
          {testResult.details.length > 0 && <Box component="ul" sx={{ m: 0, pl: 2 }}>{testResult.details.map((d) => <li key={d}>{d}</li>)}</Box>}
        </Alert>
      )}
      <Stack direction="row" sx={{ mt: 1.5, flexWrap: 'wrap', gap: 1 }}>
        <Button size="small" variant="outlined" disabled={actions.testing} onClick={() => bg(actions.test(c), 'test')}>{t('intel.settings.connectors.test')}</Button>
        <Button size="small" disabled={!c.enabled || Boolean(run)} onClick={() => bg(actions.sync(c, false), 'sync')}>{run ? t('intel.sync.progress.syncing') : t('intel.sync.syncNow')}</Button>
        {remoteMcp && (
          <>
            <Button size="small" disabled={actions.discovering} onClick={() => bg(actions.discover(c), 'discover')}>{t('intel.settings.connectors.discover')}</Button>
            <Button size="small" onClick={() => setShowTools((v) => !v)}>{showTools ? t('intel.settings.connectors.hideTools') : t('intel.settings.connectors.showTools', { vars: { count: c.tools.length } })}</Button>
          </>
        )}
        <Button size="small" onClick={onEdit}>{t('intel.common.edit')}</Button>
        {!oauthGmail && !builtin && <Button size="small" color="error" onClick={() => setConfirm(true)}>{t('intel.common.delete')}</Button>}
      </Stack>
      {remoteMcp && (
        <Collapse in={showTools} unmountOnExit>
          <Box sx={{ mt: 1.5 }}>
            <ToolsTable connector={c} onClass={(tool, cls) => bg(actions.setToolClass(c, tool, cls), 'class')} />
          </Box>
        </Collapse>
      )}
      <ConfirmDialog open={confirm} title={t('intel.settings.connectors.deleteTitle')} message={t('intel.settings.connectors.deleteText', { vars: { name: c.name } })} destructive confirmLabel={t('intel.common.delete')} onConfirm={() => { setConfirm(false); bg(actions.remove(c), 'remove'); }} onClose={() => setConfirm(false)} />
    </Paper>
  );
}
