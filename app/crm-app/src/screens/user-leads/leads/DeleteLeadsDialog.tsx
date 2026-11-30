import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppDeleteUserLeadsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

interface Props {
  ids: readonly string[];
  onClose: () => void;
  /** How many were deleted. */
  onDeleted: (count: number) => void;
}

/** Deletes the ticked leads after a yes. */
export function DeleteLeadsDialog({ ids, onClose, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('UserLeads');
  const remove = () =>
    run('delete', async () => {
      const { waDeleteUserLeads } = await gqlRequest(CrmAppDeleteUserLeadsDocument, {
        ids: [...ids],
      });
      onDeleted(waDeleteUserLeads);
    });
  return (
    <ConfirmDialog
      open
      title={t('crmWaLeads.remove.title', { count: ids.length })}
      message={t('crmWaLeads.remove.body', { count: ids.length })}
      confirmLabel={t('shell.common.delete')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={busy !== null}
      error={error}
      onConfirm={() => fireAndForget(remove(), logs.crmApp, 'crm-app/UserLeads', 'delete')}
      onCancel={onClose}
      testID="wa-leads-delete"
    />
  );
}
