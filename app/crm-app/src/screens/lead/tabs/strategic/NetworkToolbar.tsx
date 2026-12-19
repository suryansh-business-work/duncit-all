import { XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';

import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import type { StrategicEntity } from '@/features/strategic/strategicTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import type { StrategicResults } from '@/features/strategic/useStrategicResults';
import {
  CrmAppRefreshStrategicResearchDocument,
  CrmAppStrategicExportDocument,
  CrmAppStrategicResearchJobsDocument,
} from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from './ActionNotice';
import { ExportButton } from './ExportButton';

const HISTORY_LIMIT = 20;

interface HistoryProps {
  anchorId: string;
  value: string | null;
  onChange: (jobId: string | null) => void;
}

/** Show everything ever found around the centre, or only what one research found. */
export function HistoryPicker({ anchorId, value, onChange }: Readonly<HistoryProps>) {
  const { t } = useTranslation();
  const { data } = useGqlQuery(CrmAppStrategicResearchJobsDocument, {
    anchor_id: anchorId,
    limit: HISTORY_LIMIT,
  });
  const all = t('strategic.history.all');
  const options = (data?.strategicResearchJobs ?? []).map((job) => ({
    value: job.id,
    label: t('strategic.history.run', {
      vars: { date: formatDateTime(job.created_at), radius: job.config.radius_km },
    }),
  }));
  return (
    <OptionPicker
      label={t('strategic.history.label')}
      value={value ?? ''}
      options={options}
      placeholder={all}
      noneLabel={all}
      onChange={(jobId) => onChange(jobId || null)}
      testID="strategic-history"
    />
  );
}

interface Props {
  anchor: StrategicEntity;
  /** A research is under way, so another cannot start. */
  running: boolean;
  reportScope: StrategicResults['reportScope'];
  onChanged: () => void;
}

/** Research the whole neighbourhood again, or take its report. */
export function NetworkToolbar({ anchor, running, reportScope, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();

  const refresh = async () => {
    const started = await action.act('refresh', async () => {
      await gqlRequest(CrmAppRefreshStrategicResearchDocument, { anchor_id: anchor.id });
      const vars = { name: anchor.name };
      return { message: t('strategic.actions.refreshStarted', { vars }), tone: 'success' };
    });
    if (started) onChanged();
  };
  const report = async (format: 'PDF' | 'XLSX') => {
    const variables = { ...reportScope, format };
    return (await gqlRequest(CrmAppStrategicExportDocument, variables)).strategicExport;
  };

  return (
    <YStack gap="$2">
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('strategic.actions.refreshResearch')}
          size="sm"
          variant="outline"
          disabled={anchor.research_status === 'NEVER' || running || action.busy !== null}
          loading={action.busy === 'refresh'}
          onPress={refresh}
          testID="strategic-refresh-all"
        />
        <ExportButton action={action} read={report} />
      </XStack>
      <ActionNotice action={action} testID="strategic-toolbar-notice" />
    </YStack>
  );
}
