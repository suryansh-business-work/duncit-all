import { Alert, Box, Paper, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation, type Translate } from '@duncit/shell';
import { waLogActionKey, waLogActionRuns, waLogLevelView, waLogSourceKey } from '@duncit/utils';
import CodeChip from '../CodeChip';
import type { WaGatewayLogRow } from '../waOps.gql';
import { useLogActions } from './useLogActions';

/** The note the server leaves when a problem goes away without a person. */
const AUTO_NOTE = 'AUTO';

interface Props {
  log: WaGatewayLogRow;
  onChanged: (log: WaGatewayLogRow) => void;
}

function handledLine(t: Translate, log: WaGatewayLogRow, resolvedAt: string): string {
  const date = formatDateTime(resolvedAt);
  if (log.resolved_note === AUTO_NOTE) return t('crmWaGen.logs.handledAuto', { vars: { date } });
  return t('crmWaGen.logs.handledBy', { vars: { name: log.resolved_by_name || t('crmWa.common.unknown'), date } });
}

/** Who closed the log and why; nothing while it is open. */
function HandledNote({ log }: Readonly<{ log: WaGatewayLogRow }>) {
  const { t } = useTranslation();
  if (!log.resolved_at) return null;
  const note = log.resolved_note === AUTO_NOTE ? t('crmWaGen.logs.noteAuto') : log.resolved_note;
  return (
    <Alert severity="success">
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {handledLine(t, log, log.resolved_at)}
      </Typography>
      {note ? <Typography variant="body2">{note}</Typography> : null}
    </Alert>
  );
}

/** One gateway log: what the gateway said, what to do, the button that does it, and AI's explanation. */
export default function LogDetail({ log, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const actions = useLogActions(onChanged);
  const fire = (name: string, work: () => Promise<unknown>) => fireAndForget(work(), logs.portal.crm, 'WaLogsDialog', name);
  const runLabel = log.action === 'PAUSE_SENDING' ? t('crmWaGen.logs.runPause') : t('crmWaGen.logs.runReconnect');
  const runAction = log.action === 'PAUSE_SENDING' ? actions.pause : () => actions.reconnect(log.account_id ?? null);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <CodeChip view={waLogLevelView(log.level)} />
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {[t(waLogSourceKey(log.source)), log.code].join(' · ')}
        </Typography>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('crmWaGen.logs.seen', { count: log.count, vars: { date: formatDateTime(log.last_at) } })}
      </Typography>
      <HandledNote log={log} />
      {actions.error ? (
        <Alert severity="error" onClose={actions.clearError}>
          {actions.error}
        </Alert>
      ) : null}
      <Box>
        <Typography component="h3" variant="subtitle2">
          {t('crmWaGen.logs.detail')}
        </Typography>
        <Paper variant="outlined" sx={{ p: 1.5, maxHeight: 200, overflow: 'auto' }}>
          <Typography variant="body2" sx={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {log.detail || t('crmWaGen.logs.noDetail')}
          </Typography>
        </Paper>
      </Box>
      <Box>
        <Typography component="h3" variant="subtitle2">
          {t('crmWaGen.logs.whatToDo')}
        </Typography>
        <Typography variant="body2" sx={{ mb: 1 }}>
          {t(waLogActionKey(log.action))}
        </Typography>
        {waLogActionRuns(log.action) ? (
          <DuncitButton variant="contained" color="warning" loading={actions.saving && !actions.explaining} onClick={() => fire('action', runAction)}>
            {runLabel}
          </DuncitButton>
        ) : null}
      </Box>
      {log.ai_advice ? (
        <Alert severity="info" icon={<AutoAwesomeIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {t('crmWaGen.logs.aiTitle')}
          </Typography>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
            {log.ai_advice}
          </Typography>
        </Alert>
      ) : null}
      <Box>
        <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} loading={actions.explaining} onClick={() => fire('explain', () => actions.explain(log.id))}>
          {log.ai_advice ? t('crmWaGen.logs.explainAgain') : t('crmWaGen.logs.explain')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
