import { useId } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import { DuncitButton } from '@duncit/buttons';

import RowRangeForm from './row-range.form';
import type { SelectRowsDialogProps } from './row-range.types';

/** Picks rows From to To of a table's view, across its pages. */
export default function SelectRowsDialog({ open, total, t, onClose, onSelect }: Readonly<SelectRowsDialogProps>) {
  const formId = useId();

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('shell.rowRange.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <DialogContentText>{t('shell.rowRange.hint', { count: total })}</DialogContentText>
          <RowRangeForm
            formId={formId}
            total={total}
            t={t}
            onSubmit={(range) => {
              onSelect(range);
              onClose();
            }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained">
          {t('shell.rowRange.apply')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
