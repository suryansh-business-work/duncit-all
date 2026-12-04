import { Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import StatusVisual from './statusVisuals';
import CallLogDetails from './CallLogDetails';
import type { CommunicationLogItem } from '../../api/comms.gql';
import { EmailStatusBadge } from '../email-status';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { CRM_CALL_PROVIDER_LABEL_KEYS, crmCommsStatusTone, isCrmCallProvider } from '@duncit/utils';

const fmt = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return formatDateTime(d) || '—';
};


interface Props {
  log: CommunicationLogItem;
  onRequestTranscript: (id: string) => void;
  onSummarize: (id: string) => void;
  refreshing?: boolean;
  /** This log's summary is being generated. */
  summarizing?: boolean;
}

export default function LogRow({ log, onRequestTranscript, onSummarize, refreshing, summarizing }: Readonly<Props>) {
  const { t } = useTranslation();
  // The carrier that placed a portal or AI call names it better than the provider record.
  const carrier = isCrmCallProvider(log.call_provider) ? log.call_provider : null;
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={(theme) => ({
        p: 1.5,
        borderRadius: 1,
        border: 1,
        borderColor: 'divider',
        bgcolor: theme.palette.mode === 'dark' ? alpha(theme.palette.common.white, 0.02) : 'background.paper',
      })}
    >
      <StatusVisual type={log.type} status={log.status} />
      <Stack sx={{ flex: 1, minWidth: 0 }} spacing={0.5}>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{
            alignItems: "center",
            minWidth: 0,
            flexWrap: 'wrap'
          }}>
          <Typography component="p"
            variant="subtitle2"
            noWrap
            sx={{
              fontWeight: 800,
              minWidth: 0
            }}>
            {log.type === 'EMAIL' ? log.subject || t('crm.comms.noSubject') : t('crm.comms.callTo', { vars: { number: log.contact_value } })}
          </Typography>
          <Chip size="small" label={log.status} color={crmCommsStatusTone(log.status)} />
          {carrier ? (
            <Chip size="small" variant="outlined" color="info" label={t(CRM_CALL_PROVIDER_LABEL_KEYS[carrier])} data-testid="log-call-provider" />
          ) : (
            log.provider_name && <Chip size="small" variant="outlined" label={log.provider_name} />
          )}
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography variant="caption" noWrap sx={{
            color: "text.secondary"
          }}>
            {log.contact_name ? `${log.contact_name} · ` : ''}{log.contact_value} · {fmt(log.created_at)}
          </Typography>
          {log.type === 'EMAIL' && <EmailStatusBadge email={log.contact_value} />}
        </Stack>
        {log.error_message && (
          <Typography variant="caption" sx={{
            color: "error.main"
          }}>
            {log.error_message}
          </Typography>
        )}
        {log.type === 'CALL' && (
          <CallLogDetails
            log={log}
            onRequestTranscript={onRequestTranscript}
            onSummarize={onSummarize}
            refreshing={refreshing}
            summarizing={summarizing}
          />
        )}
      </Stack>
    </Stack>
  );
}
