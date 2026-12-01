import { Text, XStack, YStack } from 'tamagui';
import { CRM_DISCOVERY_STATUS_KEY, CRM_DISCOVERY_STATUS_TONE, crmLabelOf } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import {
  JobFailures,
  JobProgress,
  JobRequest,
  JobStats,
  PlannedSearches,
} from './DiscoveryJobDetails';
import type { DiscoveryJob } from './research.types';

interface Props {
  job: DiscoveryJob;
  /** Cancel or Retry is in flight for this job. */
  busy: boolean;
  /** Why the last Cancel or Retry of this job was refused. */
  error: string | null;
  onShow: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

/** One discovery: what it searched, how far it got, what it found, and what went wrong. */
export function DiscoveryJobCard({ job, busy, error, onShow, onCancel, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  const started = displayDateTime(job.created_at);
  const when = job.finished_at
    ? t('crm.leadResearch.jobFinishedAt', {
        vars: { started, finished: displayDateTime(job.finished_at) },
      })
    : t('crm.leadResearch.jobStartedAt', { vars: { started } });
  return (
    <Card testID={`job-${job.id}`}>
      <XStack alignItems="flex-start" gap="$2">
        <YStack flex={1} gap="$0.5">
          <Text fontWeight="700" role="heading">
            {job.label}
          </Text>
          <Text color="$muted" fontSize="$2">
            {t('crm.leadResearch.jobMeta', {
              vars: { kind: t(`crmApp.kind.${job.lead_type}`), when },
            })}
          </Text>
        </YStack>
        <ToneChip
          label={crmLabelOf(t, CRM_DISCOVERY_STATUS_KEY, job.status)}
          tone={CRM_DISCOVERY_STATUS_TONE[job.status] ?? 'default'}
        />
      </XStack>
      <JobProgress job={job} />
      <JobStats job={job} />
      <JobRequest job={job} />
      {job.plan_note ? (
        <Text color="$muted" fontSize="$2">
          {job.plan_note}
        </Text>
      ) : null}
      <PlannedSearches job={job} />
      {job.error_message ? <StatusBox tone="danger" message={job.error_message} /> : null}
      <JobFailures job={job} />
      {error ? <StatusBox tone="danger" message={error} testID={`job-error-${job.id}`} /> : null}
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crm.leadResearch.showCandidates')}
          accessibilityLabel={`${t('crm.leadResearch.showCandidates')}: ${job.label}`}
          onPress={onShow}
          size="sm"
          variant="outline"
          testID={`job-show-${job.id}`}
        />
        {job.status === 'RUNNING' ? (
          <DuncitButton
            label={t('crm.leadResearch.cancelDiscovery')}
            accessibilityLabel={`${t('crm.leadResearch.cancelDiscovery')}: ${job.label}`}
            onPress={onCancel}
            size="sm"
            variant="ghost"
            tone="danger"
            loading={busy}
            testID={`job-cancel-${job.id}`}
          />
        ) : (
          <DuncitButton
            label={t('crm.leadResearch.retryDiscovery')}
            accessibilityLabel={`${t('crm.leadResearch.retryDiscovery')}: ${job.label}`}
            onPress={onRetry}
            size="sm"
            variant="ghost"
            loading={busy}
            testID={`job-retry-${job.id}`}
          />
        )}
      </XStack>
    </Card>
  );
}
