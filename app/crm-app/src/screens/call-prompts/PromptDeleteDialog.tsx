import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useTranslation } from '@/hooks/useTranslation';
import type { usePromptDelete } from './usePromptDelete';

/** "Delete this prompt?" — from its row and from its editor. */
export function PromptDeleteDialog({
  removal,
}: Readonly<{ removal: ReturnType<typeof usePromptDelete> }>) {
  const { t } = useTranslation();
  const { target } = removal;
  return (
    <ConfirmDialog
      open={target !== null}
      title={t('crm.callPrompts.deleteStaticContent')}
      message={t('crm.callPrompts.deleteMessage', { vars: { name: target?.name ?? '' } })}
      confirmLabel={t('shell.common.delete')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={removal.busy}
      error={removal.error}
      onConfirm={() =>
        fireAndForget(removal.confirm(), logs.crmApp, 'crm-app/PromptDelete', 'delete')
      }
      onCancel={() => removal.ask(null)}
      testID="prompt-delete-dialog"
    />
  );
}
