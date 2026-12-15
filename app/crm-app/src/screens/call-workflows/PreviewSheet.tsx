import { useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import { Text, YStack } from 'tamagui';
import { CALL_WORKFLOW_DATA_SOURCE_KEYS } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { useWorkflowPreview } from '@/features/call-workflows/useWorkflowPreview';
import { useLeadSearch, type LeadRow } from '@/features/leads/useLeadSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

/** Find the lead to preview with: the CRM's lead search across every type. */
function LeadFinder({ onPick }: Readonly<{ onPick: (row: LeadRow) => void }>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const leads = useLeadSearch(search, null, t('crmApp.common.loadFailed'));
  return (
    <YStack gap="$2">
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t('crm.callWorkflow.preview.leadHint')}
        testID="preview-search"
      />
      {leads.rows.map((row) => (
        <YStack
          key={`${row.entity_type}-${row.id}`}
          {...SURFACE}
          padding="$3"
          role="button"
          aria-label={row.name}
          onPress={() => onPick(row)}
          pressStyle={{ opacity: 0.7 }}
          testID={`preview-lead-${row.id}`}
        >
          <Text fontWeight="700">{row.name}</Text>
          <Text color="$muted" fontSize="$2">
            {[t(`crmApp.kind.${row.entity_type}`), row.city].filter(Boolean).join(' · ')}
          </Text>
        </YStack>
      ))}
      {leads.rows.length === 0 ? (
        <StateView
          loading={leads.loading}
          error={leads.error}
          empty={t('crm.callWorkflow.preview.noLeads')}
        />
      ) : null}
    </YStack>
  );
}

function PreviewBody({ workflowId }: Readonly<{ workflowId: string }>) {
  const { t } = useTranslation();
  const preview = useWorkflowPreview(workflowId);
  if (!preview.lead) {
    return (
      <LeadFinder
        onPick={(row) =>
          fireAndForget(preview.run(row), logs.crmApp, 'crm-app/WorkflowPreview', 'run')
        }
      />
    );
  }
  return (
    <YStack gap="$3">
      <Text fontWeight="700">{preview.lead.name}</Text>
      <DuncitButton
        label={t('crmApp.callWorkflow.pickAnother')}
        onPress={preview.reset}
        variant="outline"
        size="sm"
        testID="preview-another"
      />
      {preview.preview ? (
        <>
          <Text fontWeight="700">{t('crm.callWorkflow.preview.data')}</Text>
          {preview.preview.data.map((item) => (
            <YStack
              key={item.source}
              {...SURFACE}
              padding="$2"
              gap="$1"
              testID={`preview-data-${item.source}`}
            >
              <Text fontWeight="600">{t(CALL_WORKFLOW_DATA_SOURCE_KEYS[item.source])}</Text>
              <Text fontSize="$2" selectable>
                {item.value}
              </Text>
            </YStack>
          ))}
          <Text fontWeight="700">{t('crm.callWorkflow.preview.instructions')}</Text>
          <Text fontSize="$2" selectable testID="preview-instructions">
            {preview.preview.instructions}
          </Text>
        </>
      ) : (
        <StateView loading={preview.loading} error={preview.error} />
      )}
    </YStack>
  );
}

interface Props {
  /** The saved workflow to preview; null while the sheet is closed. */
  workflowId: string | null;
  /** Its name, for the title. */
  name: string;
  onClose: () => void;
}

/** Preview: what the saved workflow would give the AI on a call with one lead. */
export function PreviewSheet({ workflowId, name, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={workflowId !== null}
      title={t('crm.callWorkflow.preview.title', { vars: { name } })}
      subtitle={t('crm.callWorkflow.preview.noCall')}
      onClose={onClose}
      testID="preview-sheet"
    >
      {workflowId ? <PreviewBody workflowId={workflowId} /> : null}
    </TabSheet>
  );
}
