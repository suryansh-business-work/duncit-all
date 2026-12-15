import type { ReactNode } from 'react';
import { Alert, Box, LinearProgress, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmFormatDuration, parseApiError } from '@duncit/utils';
import MetricList from '../MetricList';
import { costText, orDash } from '../labels';
import type { CallLogRow, VobizCallRecordDetail } from '../queries';
import DrawerSection from './DrawerSection';
import RefreshCostButton from './RefreshCostButton';
import type { VobizRecordState } from './useVobizCallRecord';

interface Props {
  logId: string;
  state: VobizRecordState;
  onUpdated: (row: CallLogRow) => void;
}

/** Ringing is the part of the call Vobiz counted that was not billed. */
const ringSeconds = (record: VobizCallRecordDetail) => Math.max(0, record.duration - record.billsec);

function RecordMetrics({ record }: Readonly<{ record: VobizCallRecordDetail }>) {
  const { t } = useTranslation();
  return (
    <MetricList
      items={[
        { label: t('tech.calls.colFrom'), value: orDash(record.from) },
        { label: t('tech.calls.colTo'), value: orDash(record.to) },
        { label: t('tech.calls.colDirection'), value: orDash(record.direction) },
        { label: t('tech.calls.ringTime'), value: crmFormatDuration(ringSeconds(record)) },
        { label: t('tech.calls.billedSeconds'), value: String(record.billsec) },
        { label: t('tech.calls.hangupCause'), value: orDash(record.hangup_cause) },
        { label: t('tech.calls.hangupSource'), value: orDash(record.hangup_source) },
        { label: t('tech.calls.summaryCost'), value: costText(record.total_cost, record.currency) },
        { label: t('tech.calls.streamingCost'), value: costText(record.streaming_cost, record.currency) },
        { label: t('tech.calls.currency'), value: orDash(record.currency) },
      ]}
    />
  );
}

/**
 * The call as Vobiz billed it: both numbers, ring and billed time, who hung up
 * and why, and the cost. Vobiz writes the record a little after the call ends,
 * so "not yet" is a normal state; Refresh cost reads it (and the cost) again.
 */
export default function VobizRecordSection({ logId, state, onUpdated }: Readonly<Props>) {
  const { t } = useTranslation();
  const title = t('tech.calls.vobizRecord');
  const refreshed = (row: CallLogRow) => {
    onUpdated(row);
    state.refetch();
  };

  let body: ReactNode;
  if (!state.uuid) body = <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.calls.recordNoId')}</Typography>;
  else if (state.error) body = <Alert severity="error">{parseApiError(state.error)}</Alert>;
  else if (!state.loaded) body = <LinearProgress aria-label={title} />;
  else if (state.record) body = <RecordMetrics record={state.record} />;
  else body = <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.calls.recordPending')}</Typography>;

  return (
    <DrawerSection title={title}>
      {body}
      <Box>
        <RefreshCostButton logId={logId} onUpdated={refreshed} />
      </Box>
    </DrawerSection>
  );
}
