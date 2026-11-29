import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { errorMessage } from '../../../lib/format';
import { DELETE_UPLOADED_FILE, RESCAN_UPLOADED_FILE, type DeleteFileVars } from './queries';

/** Refetched by name after a write, so the drawer shows the new status, audit and history step. */
const REFRESH = ['UploadedFile'];

/**
 * The drawer's two writes — delete (with a reason) and rescan — and their
 * outcomes. The server checks the role on both; a refusal is shown as it says.
 */
export function useFileActions(fileId: string | null, onChanged: () => void) {
  const { t } = useTranslation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteMutation, deleteState] = useMutation<unknown, DeleteFileVars>(DELETE_UPLOADED_FILE, { refetchQueries: REFRESH });
  const [rescanMutation, rescanState] = useMutation<unknown, { id: string }>(RESCAN_UPLOADED_FILE, { refetchQueries: REFRESH });

  const openDelete = () => {
    setDeleteError(null);
    setDeleteOpen(true);
  };

  const remove = async (reason: string) => {
    if (!fileId) return;
    setDeleteError(null);
    try {
      await deleteMutation({ variables: { id: fileId, reason } });
      setDeleteOpen(false);
      notifySuccess(t('uploads.delete.done'));
      onChanged();
    } catch (error: unknown) {
      setDeleteError(errorMessage(error, t('uploads.delete.failed')));
    }
  };

  const rescan = async () => {
    if (!fileId) return;
    try {
      await rescanMutation({ variables: { id: fileId } });
      notifySuccess(t('uploads.audit.rescanStarted'));
      onChanged();
    } catch (error: unknown) {
      notifyError(errorMessage(error, t('uploads.audit.rescanFailed')));
    }
  };

  return {
    deleteOpen,
    deleteError,
    deleting: deleteState.loading,
    rescanning: rescanState.loading,
    openDelete,
    closeDelete: () => setDeleteOpen(false),
    remove,
    rescan,
  };
}
