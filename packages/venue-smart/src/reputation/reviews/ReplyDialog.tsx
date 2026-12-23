import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { ReplyForm, type ReplyValues } from '../forms/reply';

interface Props {
  title: string;
  /** The reply on Google now, to edit; '' to write one. */
  text: string;
  /** Saves for approval; resolves true when it went through. */
  save: (text: string) => Promise<boolean>;
  /** Why the last save was refused (the server's words, e.g. what its checks found); '' when it was not. */
  error: string;
  onClose: () => void;
}

/** The reply form in a dialog: it closes once the reply is saved for approval, and stays open with the reason when it is refused. */
export default function ReplyDialog({ title, text, save, error, onClose }: Readonly<Props>) {
  const submit = async ({ text: reply }: ReplyValues) => {
    if (await save(reply)) onClose();
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="reputation-reply-title">
      <DialogTitle id="reputation-reply-title">{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error ? (
            <Alert severity="error" role="alert" data-testid="reputation-reply-error">
              {error}
            </Alert>
          ) : null}
          <ReplyForm text={text} onSubmit={submit} onCancel={onClose} />
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
