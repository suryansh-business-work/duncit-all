import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useWaAction } from '@/features/wa/useWaAction';
import type { WaSelectionInput } from '@/generated/graphql/graphql';
import {
  CrmAppDeleteSelectedUserLeadsDocument,
  CrmAppDeleteUserLeadsDocument,
} from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

interface Props {
  ids: readonly string[];
  /** A row range or every matching lead, with how many that is; the ticked ids are not used then. */
  rows?: { selection: WaSelectionInput; count: number } | null;
  onClose: () => void;
  /** How many were deleted. */
  onDeleted: (count: number) => void;
}

/** Deletes the picked leads after a yes. */
export function DeleteLeadsDialog({ ids, rows, onClose, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('UserLeads');
  const count = rows ? rows.count : ids.length;
  const deleted = async (): Promise<number> => {
    if (rows) {
      const data = await gqlRequest(CrmAppDeleteSelectedUserLeadsDocument, {
        selection: rows.selection,
        expected: rows.count,
      });
      return data.waDeleteSelectedUserLeads;
    }
    const data = await gqlRequest(CrmAppDeleteUserLeadsDocument, { ids: [...ids] });
    return data.waDeleteUserLeads;
  };
  const remove = () => run('delete', async () => onDeleted(await deleted()));
  return (
    <ConfirmDialog
      open
      title={t('crmWaLeads.remove.title', { count })}
      message={t('crmWaLeads.remove.body', { count })}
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
