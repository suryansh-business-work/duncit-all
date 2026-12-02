import { Alert, Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmFormatDuration } from '@duncit/utils';
import { formatDateTime } from '../../../lib/format';
import CallStatusChip from '../CallStatusChip';
import MetricList, { type Metric } from '../MetricList';
import { costText, modeLabel, orDash, providerLabel } from '../labels';
import type { CallLogRow } from '../queries';
import DrawerSection from './DrawerSection';
import RefreshCostButton from './RefreshCostButton';

interface Props {
  log: CallLogRow;
  onUpdated: (row: CallLogRow) => void;
}

/** Who, when, how long, through which carrier and at what cost. */
export default function CallDetails({ log, onUpdated }: Readonly<Props>) {
  const { t } = useTranslation();
  const aiModel: Metric[] =
    log.mode === 'AI' ? [{ label: t('tech.calls.aiModel'), value: log.ai_model || t('tech.calls.aiModelDefault') }] : [];
  return (
    <DrawerSection title={t('tech.calls.details')}>
      {log.error_message ? <Alert severity="error">{log.error_message}</Alert> : null}
      <MetricList
        items={[
          { label: t('tech.calls.colCarrier'), value: providerLabel(t, log.call_provider) },
          { label: t('tech.calls.colMode'), value: modeLabel(t, log.mode, log.ai_engine) },
          { label: t('shell.common.status'), value: <CallStatusChip status={log.status} /> },
          { label: t('tech.calls.colWhen'), value: formatDateTime(log.created_at) },
          { label: t('tech.calls.colDuration'), value: crmFormatDuration(log.duration_seconds) },
          { label: t('tech.calls.colCost'), value: costText(log.cost_amount, log.cost_currency) },
          { label: t('tech.calls.billedSeconds'), value: orDash(log.billed_seconds) },
          { label: t('tech.calls.hangupCause'), value: orDash(log.hangup_cause) },
          ...aiModel,
          { label: t('tech.calls.fromNumber'), value: orDash(log.from_number) },
          { label: t('tech.calls.agentUserId'), value: orDash(log.created_by) },
        ]}
      />
      {log.call_provider === 'VOBIZ' ? (
        <Box>
          <RefreshCostButton logId={log.id} onUpdated={onUpdated} />
        </Box>
      ) : null}
    </DrawerSection>
  );
}
