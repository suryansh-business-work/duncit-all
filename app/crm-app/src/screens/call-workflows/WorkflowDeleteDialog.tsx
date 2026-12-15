import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { WorkflowDelete } from '@/features/call-workflows/useWorkflowDelete';
import { useTranslation } from '@/hooks/useTranslation';

/** "Delete this workflow?" — from its row and from its editor. */
export function WorkflowDeleteDialog({ removal }: Readonly<{ removal: WorkflowDelete }>) {
  const { t } = useTranslation();
  const { target } = removal;
  return (
    <ConfirmDialog
      open={target !== null}
      title={t('crm.callWorkflow.deleteTitle')}
      message={t('crm.callWorkflow.deleteMessage', { vars: { name: target?.name ?? '' } })}
      confirmLabel={t('shell.common.delete')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={removal.busy}
      error={removal.error}
      onConfirm={() =>
        fireAndForget(removal.confirm(), logs.crmApp, 'crm-app/WorkflowDelete', 'delete')
      }
      onCancel={() => removal.ask(null)}
      testID="workflow-delete-dialog"
    />
  );
}
