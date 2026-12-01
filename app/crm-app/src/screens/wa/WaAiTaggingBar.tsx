import { Text, YStack } from 'tamagui';
import { waPercent } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import { SURFACE } from '@/components/surface';
import type { WaAiJob } from '@/features/wa/types';
import type { AiTagging } from '@/features/wa/useAiTagging';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';

type Result = { tone: 'success' | 'danger' | 'info'; text: string };

/** How a job ended, in words. */
function resultOf(t: Translate, job: WaAiJob): Result {
  if (job.status === 'DONE')
    return { tone: 'success', text: t('crmWaGen.aiJob.done', { count: job.tagged }) };
  if (job.status === 'CANCELLED') return { tone: 'info', text: t('crmWaGen.aiJob.cancelled') };
  const text = job.error
    ? t('crmWaGen.aiJob.failed', { vars: { error: job.error } })
    : t('crmWaGen.aiJob.failedNoReason');
  return { tone: 'danger', text };
}

/** AI tagging as it runs (progress and a stop button), and how it ended. */
export function WaAiTaggingBar({ tagging }: Readonly<{ tagging: AiTagging }>) {
  const { t } = useTranslation();
  const { job, finished, busy, error, cancel, clear } = tagging;
  if (error) {
    return (
      <TabAlert tone="danger" onClose={clear} testID="wa-ai-error">
        {error}
      </TabAlert>
    );
  }
  if (job) {
    const title = job.mode === 'GROUPS' ? t('crmWaGen.aiJob.groups') : t('crmWaGen.aiJob.leads');
    const progress = t('crmWaGen.aiJob.progress', {
      vars: { processed: job.processed, total: job.total, tagged: job.tagged },
    });
    return (
      <YStack {...SURFACE} gap="$2" testID="wa-ai-job">
        <Text fontWeight="700">{title}</Text>
        <ProgressLine value={waPercent(job.processed, job.total)} label={title} />
        <Text color="$muted" fontSize="$2" role="status" aria-live="polite">
          {job.total > 0 ? progress : t('crmWaGen.aiJob.starting')}
        </Text>
        <DuncitButton
          label={t('crmWaGen.aiJob.cancel')}
          onPress={() => fireAndForget(cancel(), logs.crmApp, 'crm-app/WaAiTagging', 'cancel')}
          variant="ghost"
          tone="danger"
          size="sm"
          loading={busy}
          testID="wa-ai-cancel"
        />
      </YStack>
    );
  }
  if (!finished) return null;
  const result = resultOf(t, finished);
  return (
    <TabAlert tone={result.tone} onClose={clear} testID="wa-ai-result">
      {result.text}
    </TabAlert>
  );
}
