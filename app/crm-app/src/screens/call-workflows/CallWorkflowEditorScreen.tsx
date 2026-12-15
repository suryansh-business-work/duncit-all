import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { useWorkflowDelete } from '@/features/call-workflows/useWorkflowDelete';
import { useWorkflowEditor } from '@/features/call-workflows/useWorkflowEditor';
import {
  CallWorkflowForm,
  callWorkflowDetailsDefaults,
  type CallWorkflowDetailsValues,
} from '@/forms/call-workflow';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { PreviewSheet } from './PreviewSheet';
import { WorkflowDeleteDialog } from './WorkflowDeleteDialog';
import { WorkflowSteps } from './WorkflowSteps';

/**
 * Add or edit one Dynamic Content workflow — the portal's editor on a phone:
 * its own fields, its steps as cards (no canvas), Save, Preview against a
 * lead once saved, and Delete after a confirm.
 */
export function CallWorkflowEditorScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'CallWorkflowEditor'>>();
  const id = params.id ?? null;
  const editor = useWorkflowEditor(id, () => navigation.goBack());
  const removal = useWorkflowDelete(() => navigation.goBack());
  const [previewing, setPreviewing] = useState(false);
  const { workflow, graph } = editor;

  useEffect(() => {
    navigation.setOptions({
      title: id ? t('crm.callWorkflow.editTitle') : t('crm.callWorkflow.newTitle'),
    });
  }, [navigation, id, t]);

  if (!graph) {
    return (
      <YStack flex={1} backgroundColor="$background" padding="$4">
        <StateView
          loading={editor.saved.loading}
          error={editor.saved.error}
          empty={t('crm.callWorkflow.notFound')}
          onRetry={editor.saved.refetch}
        />
      </YStack>
    );
  }
  const values: CallWorkflowDetailsValues = workflow
    ? {
        name: workflow.name,
        description: workflow.description,
        entry_conditions: workflow.entry_conditions,
        is_active: workflow.is_active,
      }
    : callWorkflowDetailsDefaults;

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        {editor.error ? <AuthAlert message={editor.error} testID="workflow-error" /> : null}
        <CallWorkflowForm
          key={workflow?.id ?? 'new'}
          values={values}
          submitLabel={t('crm.callWorkflow.save')}
          onSubmit={editor.save(graph)}
        >
          <WorkflowSteps graph={graph} errors={editor.errors} onChange={editor.change} />
        </CallWorkflowForm>
        {workflow ? (
          <>
            <DuncitButton
              label={t('crm.callWorkflow.preview.open')}
              onPress={() => setPreviewing(true)}
              variant="outline"
              fullWidth
              testID="workflow-preview"
            />
            <DuncitButton
              label={t('shell.common.delete')}
              onPress={() => removal.ask(workflow)}
              variant="outline"
              tone="danger"
              fullWidth
              testID="workflow-delete"
            />
            <PreviewSheet
              workflowId={previewing ? workflow.id : null}
              name={workflow.name}
              onClose={() => setPreviewing(false)}
            />
          </>
        ) : (
          <Text color="$muted" fontSize="$2">
            {t('crm.callWorkflow.preview.saveFirst')}
          </Text>
        )}
      </ScrollView>
      <WorkflowDeleteDialog removal={removal} />
    </YStack>
  );
}
