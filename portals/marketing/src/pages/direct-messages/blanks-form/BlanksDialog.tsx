import { useId } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import BlanksForm from './blanks.form';
import type { BlanksFormProps } from './blanks.types';

/** Stands between a message with blanks and the person it is for. */
export default function BlanksDialog(props: Readonly<BlanksFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={props.onCancel} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="blanks-dialog">
      <DialogTitle id={titleId}>{t('marketing.blanks.title')}</DialogTitle>
      <DialogContent>
        <BlanksForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
