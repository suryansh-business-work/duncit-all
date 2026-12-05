import { Box, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { categoryLabel, waMoney, waRate } from '../helpers';
import { useWaCurrency } from '../useWaCurrency';
import { STATE_KEYS, VERIFICATION_KEYS, labelOf } from './deliveryHelpers';
import type { DeliveryMessage } from './queries';

/** Label and value pairs as a description list; an empty value is left out. */
export function FieldList({ fields }: Readonly<{ fields: ReadonlyArray<readonly [string, string]> }>) {
  const shown = fields.filter(([, value]) => value !== '');
  return (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, columnGap: 2, rowGap: 1, m: 0 }}>
      {shown.map(([label, value]) => (
        <Box key={label} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word', whiteSpace: 'pre-line' }}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Who and what it was, where it is and how sure that is, what it cost, and who sent it. */
export default function DrawerSummary({ message }: Readonly<{ message: DeliveryMessage }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const currency = useWaCurrency();
  const when = (value?: string | null) => (value ? formatDateTime(value) : '');
  const actual = message.actual_cost == null ? t('waDelivery.stats.notReported') : waMoney(message.actual_cost, currency);
  const retries = message.retries.map((retry) => `${when(retry.created_at) || EM_DASH} · ${labelOf(t, STATE_KEYS, retry.delivery_status)}`).join('\n');

  return (
    <FieldList
      fields={[
        [t('waDelivery.drawer.field.recipient'), [message.recipient_name, message.phone].filter(Boolean).join(' · ')],
        [t('waDelivery.drawer.field.campaign'), message.campaign],
        [t('waDelivery.drawer.field.template'), [message.template_name, message.template_language].filter(Boolean).join(' · ')],
        [t('waDelivery.drawer.field.templateStatus'), message.template_status],
        [t('waDelivery.drawer.field.category'), message.category ? categoryLabel(message.category) : ''],
        [t('waDelivery.drawer.field.source'), [message.provider, message.source].filter(Boolean).join(' · ')],
        [t('waDelivery.drawer.field.scenario'), message.event_key],
        [t('waDelivery.drawer.field.messageStatus'), message.message_status],
        [t('waDelivery.drawer.field.verification'), labelOf(t, VERIFICATION_KEYS, message.verification)],
        [t('waDelivery.drawer.field.messageId'), message.message_id],
        [t('waDelivery.drawer.field.wamid'), message.wamid],
        [t('waDelivery.drawer.field.failure'), message.failure_reason],
        [t('waDelivery.drawer.field.failureCode'), message.failure_code],
        [t('waDelivery.drawer.field.whatsappCode'), message.resolved_failure_code],
        [t('waDelivery.drawer.field.rate'), message.msg_rate > 0 ? waRate(message.msg_rate, currency) : ''],
        [t('waDelivery.drawer.field.cost'), waMoney(message.cost, currency)],
        [t('waDelivery.drawer.field.actualCost'), actual],
        [t('waDelivery.drawer.field.retryOf'), message.retry_of],
        [t('waDelivery.drawer.field.retries'), retries],
        [t('waDelivery.drawer.field.initiatedBy'), message.initiated_by_name || t('waDelivery.drawer.field.system')],
        [t('waDelivery.drawer.field.lastChecked'), when(message.last_checked_at)],
        [t('waDelivery.drawer.field.checkError'), message.check_error],
      ]}
    />
  );
}
