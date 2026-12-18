import { useState } from 'react';
import { XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';

import { ActionSheet } from '@/components/ActionSheet';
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
import { shareBase64File } from '@/services/files';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from './ActionNotice';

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

/** Research the whole neighbourhood again, or take its report. A report is made for this person; no link to it exists. */
export function NetworkToolbar({ anchor, running, reportScope, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const [choosing, setChoosing] = useState(false);

  const refresh = async () => {
    const started = await action.act('refresh', async () => {
      await gqlRequest(CrmAppRefreshStrategicResearchDocument, { anchor_id: anchor.id });
      const vars = { name: anchor.name };
      return { message: t('strategic.actions.refreshStarted', { vars }), tone: 'success' };
    });
    if (started) onChanged();
  };
  const save = (format: 'PDF' | 'XLSX') =>
    action.act('export', async () => {
      const variables = { ...reportScope, format };
      const { strategicExport } = await gqlRequest(CrmAppStrategicExportDocument, variables);
      const { base64, filename, mime_type, count, total } = strategicExport;
      const shared = await shareBase64File(base64, filename, mime_type);
      return shared
        ? { message: t('strategic.actions.exported', { vars: { count, total } }), tone: 'success' }
        : { message: t('crmApp.listTools.cannotShare'), tone: 'warning' };
    });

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
        <DuncitButton
          label={t('strategic.actions.export')}
          size="sm"
          variant="outline"
          disabled={action.busy !== null}
          loading={action.busy === 'export'}
          onPress={() => setChoosing(true)}
          testID="strategic-export"
        />
      </XStack>
      <ActionNotice action={action} testID="strategic-toolbar-notice" />
      <ActionSheet
        open={choosing}
        title={t('strategic.actions.export')}
        actions={[
          {
            key: 'pdf',
            label: t('strategic.actions.exportPdf'),
            icon: 'picture-as-pdf',
            onPress: () => save('PDF'),
          },
          {
            key: 'xlsx',
            label: t('strategic.actions.exportXlsx'),
            icon: 'table-chart',
            onPress: () => save('XLSX'),
          },
        ]}
        onClose={() => setChoosing(false)}
        testID="strategic-export-sheet"
      />
    </YStack>
  );
}
