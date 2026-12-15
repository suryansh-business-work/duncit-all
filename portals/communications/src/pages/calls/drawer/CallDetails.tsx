import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmFormatDuration } from '@duncit/utils';
import { formatDateTime } from '../../../lib/format';
import CallStatusChip from '../CallStatusChip';
import MetricList, { type Metric } from '../MetricList';
import { costText, directionLabel, modeLabel, orDash, providerLabel, purposeLabel } from '../labels';
import type { CallLogRow } from '../queries';
import DrawerSection from './DrawerSection';

interface Props {
  log: CallLogRow;
  /** When Vobiz says the call ended (from its record); null when it has not said. */
  endedAt: string | null | undefined;
}

/** Who called whom, which way, for what, when, how long, through which carrier and at what cost. */
export default function CallDetails({ log, endedAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const aiModel: Metric[] =
    log.mode === 'AI' ? [{ label: t('tech.calls.aiModel'), value: log.ai_model || t('tech.calls.aiModelDefault') }] : [];
  return (
    <DrawerSection title={t('tech.calls.overview')}>
      {log.error_message ? <Alert severity="error">{log.error_message}</Alert> : null}
      <MetricList
        items={[
          { label: t('tech.calls.colContact'), value: log.contact_name || log.contact_value, hint: log.contact_name ? log.contact_value : undefined },
          { label: t('tech.calls.colDirection'), value: directionLabel(t, log.direction) },
          { label: t('tech.calls.colPurpose'), value: purposeLabel(t, log.call_purpose) },
          { label: t('tech.calls.colCarrier'), value: providerLabel(t, log.call_provider) },
          { label: t('tech.calls.colMode'), value: modeLabel(t, log.mode, log.ai_engine) },
          { label: t('shell.common.status'), value: <CallStatusChip status={log.status} /> },
          { label: t('tech.calls.colWhen'), value: formatDateTime(log.created_at) },
          { label: t('tech.calls.answeredAt'), value: formatDateTime(log.answered_at) },
          { label: t('tech.calls.endedAt'), value: formatDateTime(endedAt) },
          { label: t('tech.calls.statTalkTime'), value: crmFormatDuration(log.duration_seconds) },
          { label: t('tech.calls.colCost'), value: costText(log.cost_amount, log.cost_currency) },
          { label: t('tech.calls.billedSeconds'), value: orDash(log.billed_seconds) },
          { label: t('tech.calls.hangupCause'), value: orDash(log.hangup_cause) },
          ...aiModel,
          { label: t('tech.calls.fromNumber'), value: orDash(log.from_number) },
          { label: t('tech.calls.agentUserId'), value: orDash(log.created_by) },
        ]}
      />
    </DrawerSection>
  );
}
