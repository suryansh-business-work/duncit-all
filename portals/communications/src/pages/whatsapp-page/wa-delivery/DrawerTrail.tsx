import { Box, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { EM_DASH } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DELIVERY_COLORS, PROCESSING_COLORS, PROCESSING_KEYS, STATE_KEYS, WEBHOOK_RESULT_KEYS, labelOf } from './deliveryHelpers';
import type { DeliveryMessage } from './queries';

function Empty({ text }: Readonly<{ text: string }>) {
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {text}
    </Typography>
  );
}

/** AiSensy's own answer to the send, redacted, and every API call logged for the message. */
export function DrawerProvider({ message }: Readonly<{ message: DeliveryMessage }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2" component="h3">
        {t('waDelivery.drawer.providerResponse')}
      </Typography>
      {message.provider_response ? (
        <Box component="pre" sx={{ m: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {message.provider_response}
        </Box>
      ) : (
        <Empty text={t('waDelivery.drawer.noProviderResponse')} />
      )}
      <Typography variant="subtitle2" component="h3">
        {t('waDelivery.drawer.apiCalls')}
      </Typography>
      {message.api_calls.length === 0 && <Empty text={t('waDelivery.drawer.noApiCalls')} />}
      <List dense disablePadding>
        {message.api_calls.map((call) => (
          <ListItem key={call.id} disableGutters divider>
            <ListItemText
              primary={`${call.operation} · ${call.status_code ?? EM_DASH} · ${t('openwa.milliseconds', { vars: { count: call.duration_ms } })}`}
              secondary={[formatDateTime(call.at), call.error].filter(Boolean).join(' · ')}
              slotProps={{ primary: { sx: { color: call.ok ? 'text.primary' : 'error.main' } } }}
            />
          </ListItem>
        ))}
      </List>
    </Stack>
  );
}

/**
 * Every webhook post AiSensy made about the message: accepted or refused,
 * what processing did with it, and the state it carried. Empty means WhatsApp
 * has reported nothing yet — not that the message arrived.
 */
export function DrawerWebhooks({ events }: Readonly<{ events: DeliveryMessage['webhook_events'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (events.length === 0) return <Empty text={t('waDelivery.drawer.noWebhooks')} />;
  return (
    <List dense disablePadding aria-label={t('waDelivery.drawer.webhooks')}>
      {events.map((event) => (
        <ListItem key={event.id} disableGutters divider>
          <ListItemText
            primary={
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="body2">{formatDateTime(event.at)}</Typography>
                <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                  {event.event}
                </Typography>
                <StatusChip status={event.result} colorMap={{ ACCEPTED: 'success', REJECTED: 'error' }} label={labelOf(t, WEBHOOK_RESULT_KEYS, event.result)} />
                {event.processing_status && (
                  <StatusChip status={event.processing_status} colorMap={PROCESSING_COLORS} label={labelOf(t, PROCESSING_KEYS, event.processing_status)} />
                )}
                {event.delivery_state && (
                  <StatusChip status={event.delivery_state} colorMap={DELIVERY_COLORS} label={labelOf(t, STATE_KEYS, event.delivery_state)} variant="outlined" />
                )}
              </Stack>
            }
            secondary={[event.failure_code, event.failure_reason, event.error].filter(Boolean).join(' · ') || undefined}
          />
        </ListItem>
      ))}
    </List>
  );
}
