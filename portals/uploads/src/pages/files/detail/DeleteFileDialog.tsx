import { useId } from 'react';
import { Dialog, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DeleteForm } from './delete-form';

interface DeleteFileDialogProps {
  open: boolean;
  fileName: string;
  deleting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onDelete: (reason: string) => void;
}

/**
 * Confirms a delete and asks why. A modal MUI dialog — never the browser's
 * confirm — so focus moves into it, Escape cancels and the title names it.
 * The form remounts on every open, so a reason typed last time is not reused.
 */
export default function DeleteFileDialog({ open, fileName, deleting, errorMessage, onClose, onDelete }: Readonly<DeleteFileDialogProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open={open} onClose={deleting ? undefined : onClose} aria-labelledby={titleId} fullWidth maxWidth="sm">
      <DialogTitle id={titleId}>{t('uploads.delete.title')}</DialogTitle>
      {open ? (
        <DeleteForm fileName={fileName} deleting={deleting} errorMessage={errorMessage} onCancel={onClose} onSubmit={onDelete} />
      ) : null}
    </Dialog>
  );
}
