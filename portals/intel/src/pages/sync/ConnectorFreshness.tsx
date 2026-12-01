import { useMutation } from '@apollo/client/react';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SyncIcon from '@mui/icons-material/Sync';
import type { IntelConnector, IntelSyncProgress } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { ENV_LABEL_KEYS, SOURCE_LABEL_KEYS, sourceIcon } from '../../components/sources';
import ConnectorStatusChip from '../../components/sync/ConnectorStatusChip';
import ScheduleLine from '../../components/sync/ScheduleLine';
import SyncProgressBar from '../../components/sync/SyncProgressBar';
import { INTEL_SET_CONNECTOR_PAUSED, INTEL_SYNC_CONNECTOR } from '../../graphql/admin';
import { relativeTime } from '../../lib/time';

interface Props {
  connector: IntelConnector;
  /** Its sync that is waiting or running now, if there is one. */
  run: IntelSyncProgress | null;
  onChanged: () => void;
}

/** One connector's freshness: state, how far its sync is, last and next sync, size — with Sync now, Full sync and Pause/Resume. */
export default function ConnectorFreshness({ connector: c, run: active, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [sync, syncState] = useMutation(INTEL_SYNC_CONNECTOR);
  const [pause, pauseState] = useMutation(INTEL_SET_CONNECTOR_PAUSED);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      notifySuccess(done);
      onChanged();
    } catch (err) {
      notifyError(parseApiError(err, t('intel.sync.actionFailed')));
    }
  };
  const busy = syncState.loading || pauseState.loading;
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, height: '100%' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Box sx={{ color: 'primary.main', display: 'flex' }} aria-hidden>{sourceIcon(c.kind)}</Box>
        <Typography variant="subtitle2" noWrap sx={{ flex: 1, minWidth: 0 }}>{c.name}</Typography>
        <ConnectorStatusChip connector={c} syncing={Boolean(active)} />
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
        {[t(SOURCE_LABEL_KEYS[c.kind] ?? 'intel.sources.MEDIA'), t(ENV_LABEL_KEYS[c.environment] ?? 'intel.env.STAGING'), t('intel.sync.indexed', { vars: { count: c.indexed_count } })].join(' · ')}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p">
        {t('intel.sync.lastSync', { vars: { when: relativeTime(c.last_sync_at, t) } })}
        {c.sync_paused ? ` · ${t('intel.sync.paused')}` : ''}
        {c.enabled ? '' : ` · ${t('intel.sync.disabled')}`}
      </Typography>
      <ScheduleLine connector={c} />
      {active && <SyncProgressBar run={active} name={c.name} />}
      {c.last_error && <Typography variant="caption" color="error" component="p" sx={{ mt: 0.5, wordBreak: 'break-word' }}>{c.last_error}</Typography>}
      <Stack direction="row" sx={{ mt: 1, flexWrap: 'wrap', gap: 0.5 }}>
        <Button size="small" startIcon={<SyncIcon />} disabled={busy || !c.enabled || Boolean(active)} onClick={() => run(() => sync({ variables: { id: c.id, full: false } }), t('intel.sync.queued'))}>
          {active ? t('intel.sync.progress.syncing') : t('intel.sync.syncNow')}
        </Button>
        <Button size="small" disabled={busy || !c.enabled || Boolean(active)} onClick={() => run(() => sync({ variables: { id: c.id, full: true } }), t('intel.sync.queued'))}>
          {t('intel.sync.fullSync')}
        </Button>
        <Button size="small" startIcon={c.sync_paused ? <PlayArrowIcon /> : <PauseIcon />} disabled={busy} onClick={() => run(() => pause({ variables: { id: c.id, paused: !c.sync_paused } }), c.sync_paused ? t('intel.sync.resumed') : t('intel.sync.pausedDone'))}>
          {c.sync_paused ? t('intel.sync.resume') : t('intel.sync.pause')}
        </Button>
      </Stack>
    </Paper>
  );
}
