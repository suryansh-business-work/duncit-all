import { Box, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';

import { useTranslation } from '../i18n';
import { logKindLabel, logSourceLabel, logStatusLabel, prettyJson } from '../labels';
import type { IntegrationLog } from '../types';
import CodeBlock from '../CodeBlock';

interface Props {
  log: IntegrationLog | null;
  formatDateTime: (iso: string) => string;
  onClose: () => void;
  onRetry: (deliveryId: string) => Promise<void>;
}

/** One log row in full. Request and response were masked by the server before they were stored. */
export default function LogDrawer({ log, formatDateTime, onClose, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.logs';
  /** Only an undelivered callback or message can be sent again. */
  const retryId = log && log.status !== 'SUCCESS' ? log.delivery_id : null;
  const facts: Array<[string, string]> = log
    ? [
        [t(`${ns}.when`), log.created_at ? formatDateTime(log.created_at) : ''],
        [t(`${ns}.kind`), logKindLabel(t, log.kind)],
        [t(`${ns}.status`), logStatusLabel(t, log.status)],
        [t(`${ns}.source`), log.source ? logSourceLabel(t, log.source) : ''],
        [t(`${ns}.integration`), log.integration],
        [t(`${ns}.event`), log.event_type],
        [t(`${ns}.correlation`), log.correlation_id],
        [t(`${ns}.requestNo`), log.request_no],
        [t(`${ns}.applicant`), log.applicant_id],
        [t(`${ns}.meeting`), log.meeting_id],
        [t(`${ns}.crmLead`), log.crm_lead_id],
        [t(`${ns}.duration`), t(`${ns}.durationMs`, { vars: { ms: log.duration_ms } })],
        [t(`${ns}.retries`), String(log.retry_count)],
        [t(`${ns}.error`), log.error],
        [t(`${ns}.summary`), log.summary],
      ]
    : [];

  return (
    <Drawer anchor="right" open={log !== null} onClose={onClose} aria-labelledby="oi-log-title" slotProps={{ paper: { sx: { width: { xs: '100%', sm: 520 } } } }}>
      <Box sx={{ p: 2 }} data-testid="log-drawer">
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography id="oi-log-title" variant="h6" component="h2">
            {t(`${ns}.details`)}
          </Typography>
          <DuncitIconButton aria-label={t('onboardingIntegrations.close')} onClick={onClose}>
            <CloseIcon />
          </DuncitIconButton>
        </Stack>
        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 2, rowGap: 0.5, m: 0 }}>
          {facts
            .filter(([, value]) => value !== '')
            .map(([label, value]) => (
              <Box key={label} sx={{ display: 'contents' }}>
                <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
                  {label}
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word' }}>
                  {value}
                </Typography>
              </Box>
            ))}
        </Box>
        {log?.request && (
          <>
            <Typography variant="subtitle2" component="h3" sx={{ mt: 2 }}>
              {t(`${ns}.request`)}
            </Typography>
            <CodeBlock text={prettyJson(log.request)} label={t(`${ns}.request`)} />
          </>
        )}
        {log?.response && (
          <>
            <Typography variant="subtitle2" component="h3" sx={{ mt: 2 }}>
              {t(`${ns}.response`)}
            </Typography>
            <CodeBlock text={prettyJson(log.response)} label={t(`${ns}.response`)} />
          </>
        )}
        {retryId && (
          <DuncitButton variant="contained" sx={{ mt: 2 }} onClick={() => onRetry(retryId)} data-testid="log-retry-delivery">
            {t(`${ns}.retryDelivery`)}
          </DuncitButton>
        )}
      </Box>
    </Drawer>
  );
}
