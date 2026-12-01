import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import {
  JOB_FAILED_KEYS,
  JOB_STATUS_KEYS,
  JOB_TITLE_KEYS,
  isJobRunning,
  jobPercent,
  type BackgroundJob,
  type BackgroundJobStatus,
  type CrmTone,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';

const TONE: Record<BackgroundJobStatus, CrmTone> = {
  RUNNING: 'info',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
};

interface Props {
  job: BackgroundJob;
  onCancel: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}

/** One job: what it is, how far it got, what could not be done and why it stopped. */
export function BackgroundJobRow({ job, onCancel, onDismiss }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const running = isJobRunning(job);
  const action = running ? 'cancel' : 'dismiss';
  const percent = jobPercent(job);
  const reason = job.error_message || job.failures[0]?.message;
  const act = async () => {
    if (busy) return;
    setBusy(true);
    await (running ? onCancel(job.id) : onDismiss(job.id));
    setBusy(false);
  };
  return (
    <YStack {...SURFACE} gap="$2" testID={`background-job-${job.id}`}>
      <XStack gap="$2" alignItems="flex-start">
        <YStack flex={1}>
          <Text fontWeight="700">
            {t(JOB_TITLE_KEYS[job.kind][job.status], {
              count: running ? job.total : job.succeeded,
            })}
          </Text>
          {job.label ? (
            <Text color="$muted" fontSize="$2">
              {job.label}
            </Text>
          ) : null}
        </YStack>
        <ToneChip label={t(JOB_STATUS_KEYS[job.status])} tone={TONE[job.status]} />
      </XStack>
      <ProgressLine
        value={percent}
        label={t('shell.jobs.progressLabel', { vars: { percent } })}
        testID={`background-job-progress-${job.id}`}
      />
      <Text color="$muted" fontSize="$2">
        {t('shell.jobs.progress', {
          vars: { done: job.succeeded + job.failed, total: job.total, percent },
        })}
      </Text>
      {job.failed > 0 ? (
        <Text color="$danger" fontSize="$2">
          {t(JOB_FAILED_KEYS[job.kind], { count: job.failed })}
        </Text>
      ) : null}
      {reason ? (
        <Text color="$muted" fontSize="$2">
          {reason}
        </Text>
      ) : null}
      <XStack justifyContent="flex-end">
        <DuncitButton
          label={running ? t('shell.jobs.cancel') : t('shell.jobs.dismiss')}
          onPress={act}
          variant="ghost"
          tone={running ? 'danger' : 'primary'}
          size="sm"
          loading={busy}
          testID={`background-job-${action}-${job.id}`}
        />
      </XStack>
    </YStack>
  );
}
