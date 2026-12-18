import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { strategicPhaseLabel } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import type { StrategicJob } from '@/features/strategic/strategicTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import {
  CrmAppCancelStrategicResearchDocument,
  CrmAppRetryStrategicResearchDocument,
} from '@/graphql/strategic';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { TabAlert } from '../TabAlert';
import { ActionNotice } from './ActionNotice';
import { ResearchFindings } from './ResearchFindings';
import { ResearchStatusChip } from './StrategicChips';

/** The bar, the step in hand and the time left while it runs. */
function Running({ job }: Readonly<{ job: StrategicJob }>) {
  const { t } = useTranslation();
  const phase = strategicPhaseLabel(t, job.phase);
  const left =
    typeof job.minutes_left === 'number'
      ? t('strategic.progress.minutesLeft', { count: job.minutes_left })
      : t('strategic.progress.estimating');
  return (
    <YStack gap="$1.5">
      <ProgressLine value={job.progress} label={phase} testID="strategic-progress-bar" />
      <Text role="status" aria-live="polite">{`${phase}. ${left}`}</Text>
      <Text color="$muted" fontSize="$2">
        {t('strategic.progress.running')}
      </Text>
    </YStack>
  );
}

interface Props {
  job: StrategicJob;
  onChanged: () => void;
}

/** One research as it runs, and what came of it. It goes on at the server whether or not this is open. */
export function ResearchProgress({ job, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const [asking, setAsking] = useState(false);
  const running = job.status === 'RUNNING';
  const stopped = job.status === 'FAILED' || job.status === 'CANCELLED';

  const cancel = async () => {
    setAsking(false);
    const done = await action.act('cancel', async () => {
      await gqlRequest(CrmAppCancelStrategicResearchDocument, { id: job.id });
      return null;
    });
    if (done) onChanged();
  };
  const retry = async () => {
    const done = await action.act('retry', async () => {
      await gqlRequest(CrmAppRetryStrategicResearchDocument, { id: job.id });
      return null;
    });
    if (done) onChanged();
  };
  const startedBy = job.scheduled
    ? t('strategic.progress.scheduled')
    : t('strategic.progress.requestedBy', { vars: { name: job.requested_by } });
  const cost = t('strategic.progress.cost', {
    vars: { cost: job.ai_cost_usd.toFixed(2), tokens: job.ai_tokens },
  });

  return (
    <YStack gap="$2" testID="strategic-progress">
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <Text fontWeight="700" role="heading">
          {t('strategic.progress.title')}
        </Text>
        <ResearchStatusChip status={job.status} />
      </XStack>
      {running ? <Running job={job} /> : null}
      {job.status === 'FAILED' ? (
        <TabAlert tone="danger" testID="strategic-job-failed">
          {t('strategic.progress.failed', { vars: { reason: job.error_message } })}
        </TabAlert>
      ) : null}
      {job.status === 'CANCELLED' ? (
        <TabAlert tone="info" testID="strategic-job-cancelled">
          {t('strategic.progress.cancelled')}
        </TabAlert>
      ) : null}
      <ActionNotice action={action} testID="strategic-progress-notice" />
      {running ? (
        <DuncitButton
          label={t('strategic.progress.cancel')}
          size="sm"
          variant="outline"
          tone="danger"
          loading={action.busy !== null}
          onPress={() => setAsking(true)}
          testID="strategic-cancel"
        />
      ) : null}
      {stopped ? (
        <DuncitButton
          label={t('strategic.progress.retry')}
          size="sm"
          variant="outline"
          loading={action.busy !== null}
          onPress={retry}
          testID="strategic-retry"
        />
      ) : null}
      <ResearchFindings job={job} />
      <Text color="$muted" fontSize="$2">
        {[startedBy, cost, t('strategic.progress.limits')].join(' · ')}
      </Text>
      <ConfirmDialog
        open={asking}
        title={t('strategic.progress.cancelTitle')}
        message={t('strategic.progress.cancelBody')}
        confirmLabel={t('strategic.progress.cancel')}
        cancelLabel={t('strategic.progress.keepGoing')}
        danger
        onConfirm={cancel}
        onCancel={() => setAsking(false)}
        testID="strategic-cancel-confirm"
      />
    </YStack>
  );
}
