import { useId } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { PURPOSE_COPY } from './copy';
import ReplyOptionsForm from './reply-options.form';
import type { ReplyOptionsFormProps } from './reply-options.types';

/** Asked before the AI writes into a chat: for a suggestion, and when its auto-reply is switched on. */
export default function ReplyOptionsDialog(props: Readonly<ReplyOptionsFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={props.busy ? undefined : props.onCancel} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="reply-options-dialog">
      <DialogTitle id={titleId}>{t(PURPOSE_COPY[props.purpose].title)}</DialogTitle>
      <DialogContent>
        <ReplyOptionsForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
